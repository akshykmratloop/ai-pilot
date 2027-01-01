// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { encodeSse, type LessonEvent } from "@aipilot/protocol";
import { streamLessonEvents } from "./stream";
import { createMockFetch, type MockFetch } from "./stream.testUtils";

describe("streamLessonEvents - happy path", () => {
  let mockFetch: MockFetch;

  beforeEach(() => {
    mockFetch = createMockFetch();
  });

  it("streams a complete lesson", async () => {
    const events: LessonEvent[] = [
      {
        type: "plan",
        plan: {
          lessonId: "550e8400-e29b-41d4-a716-446655440000",
          topic: "Photosynthesis",
          title: "How Plants Make Food",
          summary: "Learn how plants convert sunlight into energy",
          steps: [
            {
              index: 0,
              title: "Sunlight",
              narration: "Plants need sunlight",
              caption: "Sun provides energy",
              visualBrief: "Show the sun",
              visualKind: "svg",
              style: "flat_vector",
              labels: [],
            },
            {
              index: 1,
              title: "Water",
              narration: "Plants need water",
              caption: "Water is essential",
              visualBrief: "Show water",
              visualKind: "canvas",
              style: "flat_vector",
              labels: [],
            },
          ],
        },
      },
      { type: "done" },
    ];

    const sse = events.map((e) => encodeSse(e)).join("");
    mockFetch.mockResolvedValueOnce(
      new Response(sse, {
        headers: { "content-type": "text/event-stream" },
      }),
    );

    const collected: LessonEvent[] = [];
    for await (const event of streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Photosynthesis", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    })) {
      collected.push(event);
    }

    expect(collected).toHaveLength(2);
    expect(collected[0]?.type).toBe("plan");
    expect(collected[1]?.type).toBe("done");
  });

  it("stops after done event", async () => {
    const mockPlan = {
      lessonId: "550e8400-e29b-41d4-a716-446655440000",
      topic: "Test",
      title: "Test",
      summary: "Test",
      steps: [
        {
          index: 0,
          title: "Step 1",
          narration: "Test",
          caption: "Test",
          visualBrief: "Test",
          visualKind: "svg" as const,
          style: "flat_vector" as const,
          labels: [],
        },
        {
          index: 1,
          title: "Step 2",
          narration: "Test",
          caption: "Test",
          visualBrief: "Test",
          visualKind: "canvas" as const,
          style: "flat_vector" as const,
          labels: [],
        },
      ],
    };

    const sse =
      encodeSse({ type: "plan", plan: mockPlan }) +
      encodeSse({ type: "done" }) +
      encodeSse({ type: "done" }); // Should not reach this

    mockFetch.mockResolvedValueOnce(
      new Response(sse, {
        headers: { "content-type": "text/event-stream" },
      }),
    );

    const collected: LessonEvent[] = [];
    for await (const event of streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    })) {
      collected.push(event);
    }

    expect(collected).toHaveLength(2);
    expect(collected[1]?.type).toBe("done");
  });

  it("ends generator quietly on AbortError", async () => {
    const controller = new AbortController();
    const signal = controller.signal;

    mockFetch.mockImplementation(() => {
      controller.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      signal,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const collected = [];
    for await (const event of gen) {
      collected.push(event);
    }

    // Should not throw, just end gracefully
    expect(collected).toHaveLength(0);
  });
});
