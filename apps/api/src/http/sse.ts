import type { OutgoingHttpHeaders } from "node:http";
import type { FastifyReply } from "fastify";
import { encodeSse, type LessonEvent } from "@aipilot/protocol";

export interface SseStream {
  /** Aborts when the client disconnects before the stream finished. */
  readonly signal: AbortSignal;
  send(event: LessonEvent): void;
  close(): void;
}

/**
 * Takes over the raw response. Headers already set on the reply (CORS, rate
 * limit, security) are carried over because a hijacked reply skips onSend.
 */
export function openSseStream(reply: FastifyReply): SseStream {
  const controller = new AbortController();
  const raw = reply.raw;
  const headers: OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(reply.getHeaders())) {
    if (value !== undefined) headers[name] = value;
  }
  reply.hijack();
  raw.writeHead(200, {
    ...headers,
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  raw.flushHeaders();
  raw.once("close", () => {
    if (!raw.writableFinished) controller.abort();
  });

  return {
    signal: controller.signal,
    send(event) {
      if (!raw.writableEnded && !controller.signal.aborted) raw.write(encodeSse(event));
    },
    close() {
      if (!raw.writableEnded) raw.end();
    },
  };
}
