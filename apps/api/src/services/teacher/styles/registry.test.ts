import { DEFAULT_STYLE } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { resolveStyle } from "./registry";

describe("resolveStyle", () => {
  it("keeps the model's per-step pick when the lesson says auto", () => {
    expect(resolveStyle("auto", "doodle")).toBe("doodle");
    expect(resolveStyle("auto", "isometric")).toBe("isometric");
  });

  it("lets an explicit lesson choice override every step", () => {
    expect(resolveStyle("whiteboard", "doodle")).toBe("whiteboard");
  });

  it("falls back to the default when auto has no step pick to keep", () => {
    expect(resolveStyle("auto")).toBe(DEFAULT_STYLE);
  });

  /**
   * The property that makes this safe to call once at ingest and never again.
   *
   * A restyle works by overriding `step.style` on the way into the generator. If the generator
   * re-resolved, this call would be `resolveStyle(explicitLessonStyle, restyledStyle)` and the
   * lesson's style would win — the student would click, watch the control spin, pay for a model
   * call, and get the same picture back. So the test states the trap rather than only the rule.
   */
  it("would discard a restyle if it were applied a second time, downstream", () => {
    const afterIngest = resolveStyle("whiteboard", "doodle");
    expect(afterIngest).toBe("whiteboard");

    const restyledByTheStudent = "comic_strip" as const;
    // What the generator must do: trust the step.
    expect(restyledByTheStudent).toBe("comic_strip");
    // What it must NOT do: resolve again against the lesson choice.
    expect(resolveStyle("whiteboard", restyledByTheStudent)).toBe("whiteboard");
  });
});
