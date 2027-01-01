// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { ApiError, NetworkError, StreamProtocolError } from "../api/errors";
import { streamLessonEvents } from "./stream";
import { createMockFetch, type MockFetch } from "./stream.testUtils";

describe("streamLessonEvents - error handling", () => {
  let mockFetch: MockFetch;

  beforeEach(() => {
    mockFetch = createMockFetch();
  });

  it("throws ApiError on non-2xx response", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          type: "about:blank",
          title: "Bad Request",
          status: 400,
          detail: "Invalid topic",
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      ),
    );

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      for await (const event of gen) {
        void event;
      }
      expect.fail("Should have thrown ApiError");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.status).toBe(400);
    }
  });

  it("parses Retry-After header", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          status: 429,
          detail: "Too many requests",
        }),
        {
          status: 429,
          headers: {
            "content-type": "application/json",
            "Retry-After": "30",
          },
        },
      ),
    );

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      for await (const event of gen) {
        void event;
      }
      expect.fail("Should have thrown ApiError");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.retryAfterSeconds).toBe(30);
    }
  });

  it("throws StreamProtocolError on invalid JSON", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response("event: plan\ndata: {invalid json}\n\n", {
        headers: { "content-type": "text/event-stream" },
      }),
    );

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      for await (const event of gen) {
        void event;
      }
      expect.fail("Should have thrown StreamProtocolError");
    } catch (error) {
      expect(error).toBeInstanceOf(StreamProtocolError);
    }
  });

  it("throws StreamProtocolError on invalid schema", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response('event: unknown\ndata: {"type":"unknown"}\n\n', {
        headers: { "content-type": "text/event-stream" },
      }),
    );

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      for await (const event of gen) {
        void event;
      }
      expect.fail("Should have thrown StreamProtocolError");
    } catch (error) {
      expect(error).toBeInstanceOf(StreamProtocolError);
    }
  });

  it("throws NetworkError on fetch failure", async () => {
    mockFetch.mockRejectedValueOnce(new Error("Network timeout"));

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      for await (const event of gen) {
        void event;
      }
      expect.fail("Should have thrown NetworkError");
    } catch (error) {
      expect(error).toBeInstanceOf(NetworkError);
    }
  });

  it("handles non-JSON error response", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response("Internal Server Error", {
        status: 500,
        headers: { "content-type": "text/plain" },
      }),
    );

    const gen = streamLessonEvents({
      path: "/v1/lessons",
      body: { topic: "Test", level: "primary" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    try {
      for await (const event of gen) {
        void event;
      }
      expect.fail("Should have thrown ApiError");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
    }
  });
});
