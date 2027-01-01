import { LessonSnapshotSchema, type LessonSnapshot } from "@aipilot/protocol";
import { apiUrl } from "./config";
import { NetworkError, StreamProtocolError, toApiError } from "./errors";

/**
 * Fetching a class the student was already in (K8, task 1.12).
 *
 * The one lesson request that is not a stream and costs nothing: the server replays a stored
 * class as the same events a fresh subscriber would have seen, so a browser reload stops buying a
 * second paid lesson.
 */

/** 404 means the class is gone or never existed. The caller then starts a new one. */
export const LESSON_GONE = null;

/**
 * The snapshot, or `null` when the lesson is gone.
 *
 * `null` rather than a throw for the 404, because it is not an error: it is the ordinary answer
 * for a class that expired while the tab was closed, and the caller's response to it is to start
 * a lesson, not to show a problem. Every other failure still throws, so a server that is down is
 * never mistaken for a lesson that ended.
 *
 * The body is parsed by `LessonSnapshotSchema` for the same reason `lib/sse/stream.ts` parses
 * every frame: a replayed event goes into the same reducer as a live one, so it has to be the
 * same shape or the classroom is rebuilt from something nobody validated.
 */
export async function fetchLessonSnapshot(
  lessonId: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<LessonSnapshot | null> {
  let response: Response;
  try {
    response = await fetchImpl(apiUrl(`/v1/lessons/${lessonId}`), {
      method: "GET",
      headers: { Accept: "application/json" },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new NetworkError(error instanceof Error ? error.message : String(error));
  }
  if (response.status === 404) return LESSON_GONE;
  if (!response.ok) throw await toApiError(response);

  const parsed = LessonSnapshotSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new StreamProtocolError("lesson snapshot failed validation");
  return parsed.data;
}
