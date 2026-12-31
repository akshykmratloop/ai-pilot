/**
 * Incremental SSE parser.
 * - Handles chunk boundaries mid-line or mid-frame.
 * - Supports CRLF, LF, CR line endings.
 * - Parses multi-line `data:` fields, comment lines, and unknown fields.
 * - Returns complete frames as { eventType, data }.
 * - flush() returns any trailing frame without a final blank line.
 */
export interface SseFrame {
  eventType: string;
  data: string;
}

export class SseParser {
  private buffer: string = "";
  private frames: SseFrame[] = [];

  /**
   * Feed a chunk and extract complete frames.
   * Returns all complete frames parsed so far; call repeatedly until empty.
   */
  feed(chunk: string): SseFrame[] {
    this.buffer += chunk;
    return this.extractFrames();
  }

  /**
   * Flush any remaining buffered data as a final frame (even without trailing blank line).
   */
  flush(): SseFrame[] {
    const frames = [...this.frames];
    if (this.buffer.trim()) {
      const frame = this.parseFieldsAsFrame(this.buffer);
      if (frame) frames.push(frame);
    }
    this.buffer = "";
    this.frames = [];
    return frames;
  }

  private extractFrames(): SseFrame[] {
    const frames: SseFrame[] = [];

    while (true) {
      // Split on blank line (double newline in any line-ending form)
      // SSE spec says a blank line ends a frame.
      const match = this.buffer.match(/\n\n|\r\n\r\n|\r\r/);
      if (!match) break;

      // Extract everything before the blank line
      const frameStr = this.buffer.substring(0, match.index);
      const frame = this.parseFieldsAsFrame(frameStr);
      if (frame) frames.push(frame);

      // Remove the frame and blank line from buffer
      this.buffer = this.buffer.substring(match.index! + match[0].length);
    }

    this.frames = frames;
    return frames;
  }

  private parseFieldsAsFrame(frameStr: string): SseFrame | null {
    const lines = frameStr.split(/\r\n|\r|\n/);
    let eventType = "message"; // default
    const dataLines: string[] = [];

    for (const line of lines) {
      if (!line || line.startsWith(":")) {
        // Comment line or empty; skip
        continue;
      }

      const colonIdx = line.indexOf(":");
      if (colonIdx === -1) {
        // Field name only, no colon (treat as "field: ")
        continue;
      }

      const field = line.substring(0, colonIdx);
      let value = line.substring(colonIdx + 1);

      // SSE spec: strip one leading space if present
      if (value.startsWith(" ")) {
        value = value.substring(1);
      }

      if (field === "event") {
        eventType = value;
      } else if (field === "data") {
        dataLines.push(value);
      }
      // Ignore unknown fields (like `id`, `retry`)
    }

    if (dataLines.length === 0) {
      return null;
    }

    // Join multi-line data with newlines
    return { eventType, data: dataLines.join("\n") };
  }
}
