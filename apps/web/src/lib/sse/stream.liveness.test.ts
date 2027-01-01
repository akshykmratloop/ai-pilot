// @vitest-environment node
import { describe, expect, it } from "vitest";
import { VISUAL_IDS } from "@/test/board.testkit";
import { NetworkError, StreamProtocolError } from "../api/errors";
import { streamLessonEvents, type LessonEvent } from "./stream";

function sseResponse(body: string): Response {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

/** A body that never ends and never sends anything, like a hung upstream. */
function silentResponse(): Response {
  return new Response(
    new ReadableStream<Uint8Array>({
      start() {
        /* deliberately never enqueues or closes */
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
}

const frame = (event: LessonEvent) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
const ERROR_EVENT: LessonEvent = { type: "error", code: "upstream_error", message: "no luck" };

async function collect(response: Response, idleTimeoutMs?: number): Promise<LessonEvent[]> {
  const events: LessonEvent[] = [];
  const stream = streamLessonEvents({
    path: "/v1/lessons",
    body: { topic: "Photosynthesis", level: "primary" },
    fetchImpl: () => Promise.resolve(response),
    ...(idleTimeoutMs === undefined ? {} : { idleTimeoutMs }),
  });
  for await (const event of stream) events.push(event);
  return events;
}

describe("streamLessonEvents - liveness", () => {
  // The measured failure: the classroom sat on a shimmering skeleton with no error and
  // nothing to retry, because the generator returned quietly when the body closed early.
  it("reports a stream that ends without done", async () => {
    const body = frame({
      type: "board_item_failed",
      visualId: VISUAL_IDS[0],
      stepIndex: 0,
      origin: "plan",
      reason: "nope",
    });
    await expect(collect(sseResponse(body))).rejects.toThrow(StreamProtocolError);
  });

  it("reports a stream that sends nothing at all", async () => {
    await expect(collect(sseResponse(""))).rejects.toThrow(StreamProtocolError);
  });

  it("accepts an error event as a terminal event", async () => {
    await expect(collect(sseResponse(frame(ERROR_EVENT)))).resolves.toEqual([ERROR_EVENT]);
  });

  it("accepts a normal stream that ends with done", async () => {
    const body = frame({ type: "done" });
    await expect(collect(sseResponse(body))).resolves.toEqual([{ type: "done" }]);
  });

  it("ignores heartbeat comment frames", async () => {
    const body = `: keep-alive\n\n${frame({ type: "done" })}`;
    await expect(collect(sseResponse(body))).resolves.toEqual([{ type: "done" }]);
  });

  it("gives up on a connection that stops sending", async () => {
    await expect(collect(silentResponse(), 20)).rejects.toThrow(NetworkError);
  });

  it("waits indefinitely when the watchdog is disabled", async () => {
    const settled = await Promise.race([
      collect(silentResponse(), 0).then(
        () => "finished",
        () => "threw",
      ),
      new Promise<string>((resolve) => setTimeout(() => resolve("still waiting"), 50)),
    ]);
    expect(settled).toBe("still waiting");
  });
});
