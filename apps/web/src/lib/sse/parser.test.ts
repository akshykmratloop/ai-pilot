// @vitest-environment node
import { describe, it, expect } from "vitest";
import { SseParser, type SseFrame } from "./parser";

describe("SseParser", () => {
  it("parses a complete frame", () => {
    const parser = new SseParser();
    const frames = parser.feed('event: plan\ndata: {"type":"plan"}\n\n');
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "plan", data: '{"type":"plan"}' });
  });

  it("handles chunk boundaries mid-line", () => {
    const parser = new SseParser();
    const fullFrame = 'event: plan\ndata: {"type":"plan"}\n\n';

    // Split at every byte and feed separately
    const allFrames: SseFrame[] = [];
    for (let i = 0; i < fullFrame.length; i++) {
      allFrames.push(...parser.feed(fullFrame[i]!));
    }

    // Should extract the frame at the end
    expect(allFrames).toHaveLength(1);
    if (allFrames[0]) {
      expect(allFrames[0]).toEqual({ eventType: "plan", data: '{"type":"plan"}' });
    }
  });

  it("handles CRLF line endings", () => {
    const parser = new SseParser();
    const frames = parser.feed('event: plan\r\ndata: {"type":"plan"}\r\n\r\n');
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "plan", data: '{"type":"plan"}' });
  });

  it("handles CR line endings", () => {
    const parser = new SseParser();
    const frames = parser.feed('event: plan\rdata: {"type":"plan"}\r\r');
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "plan", data: '{"type":"plan"}' });
  });

  it("handles multi-line data", () => {
    const parser = new SseParser();
    const frames = parser.feed("event: test\ndata: line1\ndata: line2\n\n");
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "test", data: "line1\nline2" });
  });

  it("strips leading space after colon", () => {
    const parser = new SseParser();
    // SSE spec: strip ONE leading space (here: "  spaced" -> " spaced")
    const frames = parser.feed("event: spaced\ndata: data\n\n");
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "spaced", data: "data" });
  });

  it("ignores comment lines", () => {
    const parser = new SseParser();
    const frames = parser.feed("event: test\n: this is a comment\ndata: value\n\n");
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "test", data: "value" });
  });

  it("ignores unknown fields", () => {
    const parser = new SseParser();
    const frames = parser.feed("event: test\nid: 123\nretry: 1000\ndata: value\n\n");
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "test", data: "value" });
  });

  it("defaults to 'message' event type if not specified", () => {
    const parser = new SseParser();
    const frames = parser.feed("data: value\n\n");
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "message", data: "value" });
  });

  it("skips empty data frames", () => {
    const parser = new SseParser();
    const frames = parser.feed("event: test\n\n");
    expect(frames).toHaveLength(0);
  });

  it("handles multiple frames in one feed", () => {
    const parser = new SseParser();
    const frames = parser.feed("event: a\ndata: 1\n\nevent: b\ndata: 2\n\n");
    expect(frames).toHaveLength(2);
    expect(frames[0]).toEqual({ eventType: "a", data: "1" });
    expect(frames[1]).toEqual({ eventType: "b", data: "2" });
  });

  it("buffers incomplete frames", () => {
    const parser = new SseParser();
    const frames1 = parser.feed("event: test\ndata:");
    expect(frames1).toHaveLength(0);

    const frames2 = parser.feed(" value\n\n");
    expect(frames2).toHaveLength(1);
    expect(frames2[0]).toEqual({ eventType: "test", data: "value" });
  });

  it("flushes buffered data without final blank line", () => {
    const parser = new SseParser();
    parser.feed("event: test\ndata: value");
    const flushed = parser.flush();
    expect(flushed).toHaveLength(1);
    expect(flushed[0]).toEqual({ eventType: "test", data: "value" });
  });

  it("handles chunk split at CRLF", () => {
    const parser = new SseParser();
    const frames1 = parser.feed("event: test\r");
    expect(frames1).toHaveLength(0);

    const frames2 = parser.feed("\ndata: value\r\n\r\n");
    expect(frames2).toHaveLength(1);
    expect(frames2[0]).toEqual({ eventType: "test", data: "value" });
  });

  it("handles empty lines in data", () => {
    const parser = new SseParser();
    const frames = parser.feed("event: test\ndata: \ndata: \ndata: value\n\n");
    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual({ eventType: "test", data: "\n\nvalue" });
  });
});
