import { LessonEventSchema } from "@aipilot/protocol";
import { z } from "zod";
import { apiUrl } from "../api/config";
import { ApiError, NetworkError, StreamProtocolError, toApiError } from "../api/errors";
import { SseParser } from "./parser";

export type LessonEvent = z.infer<typeof LessonEventSchema>;

export interface StreamOptions {
  path: string;
  body: Record<string, unknown>;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** No bytes for this long means the connection is hanging; 0 disables the watchdog. */
  idleTimeoutMs?: number;
}

/** Comfortably above the server's 15 s heartbeat, so a healthy stream never trips it. */
const DEFAULT_IDLE_TIMEOUT_MS = 45_000;

class IdleTimeoutError extends Error {
  constructor() {
    super("idle");
  }
}

async function readWithIdleTimeout<T>(read: Promise<T>, idleMs: number): Promise<T> {
  if (idleMs <= 0) return read;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new IdleTimeoutError()), idleMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Stream lesson or question events from the API.
 * - POST JSON body with Accept: text/event-stream.
 * - On non-2xx: throw ApiError built from problem+json.
 * - Parse SSE frames, JSON.parse + validate each with LessonEventSchema.
 * - Invalid frames throw StreamProtocolError (never silently skip).
 * - Stop after `done` event.
 * - Cancel the reader on abort or early return.
 * - Network failures throw NetworkError.
 * - Abort errors end the generator quietly.
 */
export async function* streamLessonEvents(options: StreamOptions): AsyncGenerator<LessonEvent> {
  const { path, body, signal, fetchImpl = fetch } = options;
  const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  // A stream that stops without `done` or `error` used to end this generator quietly,
  // leaving the classroom shimmering forever with nothing to retry.
  let sawTerminal = false;

  try {
    const response = await fetchImpl(apiUrl(path), {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw await toApiError(response);
    }

    if (!response.body) {
      throw new NetworkError("Response has no body");
    }

    reader = response.body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();

    while (true) {
      const { done, value } = await readWithIdleTimeout(reader.read(), idleTimeoutMs);

      if (done) {
        // Flush any remaining buffered data
        const frames = parser.flush();
        for (const frame of frames) {
          const event = parseAndValidateEvent(frame.data);
          if (event.type === "done" || event.type === "error") sawTerminal = true;
          yield event;
          if (event.type === "done") return;
        }
        if (!sawTerminal) throw new StreamProtocolError("Stream ended without a done event");
        return;
      }

      const chunk = decoder.decode(value, { stream: true });
      const frames = parser.feed(chunk);

      for (const frame of frames) {
        const event = parseAndValidateEvent(frame.data);
        if (event.type === "done" || event.type === "error") sawTerminal = true;
        yield event;

        if (event.type === "done") {
          return;
        }
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      // Abort error: end the generator quietly
      return;
    }

    if (error instanceof IdleTimeoutError) {
      throw new NetworkError(`The teacher stopped responding after ${idleTimeoutMs} ms`);
    }

    if (error instanceof ApiError || error instanceof StreamProtocolError) {
      throw error;
    }

    if (error instanceof NetworkError) {
      throw error;
    }

    if (error instanceof Error) {
      throw new NetworkError(error.message);
    }

    throw new NetworkError("Unknown error");
  } finally {
    if (reader) {
      await reader.cancel();
    }
  }
}

/**
 * Parse a JSON data frame and validate it against LessonEventSchema.
 * Throws StreamProtocolError on JSON parse error or schema validation failure.
 */
function parseAndValidateEvent(data: string): LessonEvent {
  let parsed: unknown;

  try {
    parsed = JSON.parse(data);
  } catch (error) {
    throw new StreamProtocolError(
      `Invalid JSON in frame: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const result = LessonEventSchema.safeParse(parsed);
  if (!result.success) {
    throw new StreamProtocolError(`Frame validation failed: ${result.error.message}`);
  }

  return result.data;
}
