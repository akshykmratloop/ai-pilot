import { describe, expect, it, vi } from "vitest";
import { ApiError, NetworkError, StreamProtocolError } from "./errors";
import { fetchLessonSnapshot } from "./lessons";

/**
 * Fetching a stored class (K8, task 1.12).
 *
 * The distinction every test here circles is between "that class has ended" and "something went
 * wrong", because the caller answers the first by buying a new lesson and must never answer the
 * second that way.
 */

const LESSON_ID = "550e8400-e29b-41d4-a716-446655440000";

const SNAPSHOT = {
  events: [
    {
      type: "plan_started",
      lessonId: LESSON_ID,
      topic: "Photosynthesis",
      level: "primary",
      lang: "en",
      style: "auto",
    },
  ],
  history: [],
};

const respond = (body: unknown, status = 200): typeof fetch =>
  vi.fn(async () =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: {
          "Content-Type": status === 200 ? "application/json" : "application/problem+json",
        },
      }),
    ),
  ) as unknown as typeof fetch;

describe("fetchLessonSnapshot", () => {
  it("returns the class the server replayed", async () => {
    const snapshot = await fetchLessonSnapshot(LESSON_ID, undefined, respond(SNAPSHOT));
    expect(snapshot?.events[0]).toMatchObject({ type: "plan_started", lessonId: LESSON_ID });
  });

  it("asks the lesson's own URL, with a GET", async () => {
    const fetchImpl = respond(SNAPSHOT);
    await fetchLessonSnapshot(LESSON_ID, undefined, fetchImpl);
    const [url, init] = vi.mocked(fetchImpl).mock.calls[0] ?? [];
    expect(String(url)).toContain(`/v1/lessons/${LESSON_ID}`);
    expect(init?.method).toBe("GET");
  });

  /** Not an error: it is the ordinary answer for a class that expired while the tab was shut. */
  it("answers null for a lesson that is gone", async () => {
    await expect(
      fetchLessonSnapshot(LESSON_ID, undefined, respond({ detail: "gone" }, 404)),
    ).resolves.toBeNull();
  });

  it("throws for a server that is failing, so it is never read as a lesson that ended", async () => {
    await expect(
      fetchLessonSnapshot(LESSON_ID, undefined, respond({ detail: "boom" }, 500)),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("throws for a rate limit, rather than quietly buying another lesson", async () => {
    await expect(
      fetchLessonSnapshot(LESSON_ID, undefined, respond({ detail: "slow down" }, 429)),
    ).rejects.toBeInstanceOf(ApiError);
  });

  /**
   * Validated for the same reason `lib/sse/stream.ts` validates every frame: a replayed event
   * goes into the same reducer as a live one, so it has to be the same shape or the classroom is
   * rebuilt from something nobody checked.
   */
  it("throws when the body is not a snapshot", async () => {
    await expect(
      fetchLessonSnapshot(LESSON_ID, undefined, respond({ events: [{ type: "nope" }] })),
    ).rejects.toBeInstanceOf(StreamProtocolError);
  });

  it("throws when the body is not JSON at all", async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.resolve(new Response("<html>", { status: 200 })),
    ) as unknown as typeof fetch;
    await expect(fetchLessonSnapshot(LESSON_ID, undefined, fetchImpl)).rejects.toBeInstanceOf(
      StreamProtocolError,
    );
  });

  it("reports a network failure as one", async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.reject(new TypeError("Failed to fetch")),
    ) as unknown as typeof fetch;
    await expect(fetchLessonSnapshot(LESSON_ID, undefined, fetchImpl)).rejects.toBeInstanceOf(
      NetworkError,
    );
  });

  /** An abort stays an abort: the caller tells it apart from a 404 and buys nothing. */
  it("rethrows an abort unchanged", async () => {
    const fetchImpl = vi.fn(async () =>
      Promise.reject(new DOMException("aborted", "AbortError")),
    ) as unknown as typeof fetch;
    await expect(fetchLessonSnapshot(LESSON_ID, undefined, fetchImpl)).rejects.toMatchObject({
      name: "AbortError",
    });
  });
});
