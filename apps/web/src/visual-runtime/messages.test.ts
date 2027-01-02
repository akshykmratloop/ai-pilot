import { MAX_SCENE_TEXT_CHARS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import {
  MAX_BRIDGE_MESSAGE_BYTES,
  MAX_SENTENCE_CUE,
  ParentMessageSchema,
  isWithinSizeCap,
  parseChildMessage,
} from "./messages";

/**
 * The bridge contract, tested directly rather than only through `bridge.ts`.
 *
 * These schemas are the trust boundary: everything the sandbox says arrives here first, and
 * everything the parent sends is shaped here. The rules worth their own test are the ones with a
 * decision behind them — the size cap's number, the scene bound, and `visualId`'s optionality.
 */

const VISUAL_ID = "11111111-2222-4333-8444-555555555555";

function render(overrides: Record<string, unknown> = {}): unknown {
  return {
    type: "render",
    visualId: VISUAL_ID,
    scene: "S flat_vector en\nbox a 10 10 20 20",
    preset: "flat_vector",
    lang: "en",
    htmlLang: "en",
    dir: "ltr",
    fontFloorPx: 16,
    presets: ["flat_vector"],
    langs: ["en"],
    ...overrides,
  };
}

describe("the size cap", () => {
  it("admits the largest scene the protocol allows, in Devanagari", () => {
    // The reason the cap is not §3.8's 16 KB: 6 000 Devanagari code points are ~18 000 UTF-8 bytes,
    // so a 16 KB byte cap would pass every English scene and drop valid Hindi ones. If this fails,
    // the cap has been lowered and C2/C3 regress on the size check.
    const hindi = "क".repeat(MAX_SCENE_TEXT_CHARS);
    const message = render({ scene: hindi, lang: "hi" });
    expect(new TextEncoder().encode(JSON.stringify(message)).length).toBeGreaterThan(16 * 1024);
    expect(isWithinSizeCap(message)).toBe(true);
    expect(ParentMessageSchema.safeParse(message).success).toBe(true);
  });

  it("rejects a message past the cap", () => {
    expect(isWithinSizeCap({ type: "ready", pad: "x".repeat(MAX_BRIDGE_MESSAGE_BYTES) })).toBe(
      false,
    );
  });

  it("rejects what it cannot measure, rather than passing it through unmeasured", () => {
    const cyclic: Record<string, unknown> = { type: "ready" };
    cyclic.self = cyclic;
    expect(isWithinSizeCap(cyclic)).toBe(false);
    expect(isWithinSizeCap({ type: "ready", big: 1n })).toBe(false);
  });

  it("drops an oversized child message before validating it", () => {
    const padded = { type: "ready", pad: "x".repeat(MAX_BRIDGE_MESSAGE_BYTES) };
    expect(parseChildMessage(padded)).toBeNull();
  });
});

describe("parent messages", () => {
  it("accepts a render and the reduced-motion flag", () => {
    expect(ParentMessageSchema.safeParse(render()).success).toBe(true);
    expect(ParentMessageSchema.safeParse({ type: "reduced_motion", on: true }).success).toBe(true);
  });

  it("accepts a sentence cue at either end of the engine's range", () => {
    expect(ParentMessageSchema.safeParse({ type: "cue", index: 0 }).success).toBe(true);
    expect(ParentMessageSchema.safeParse({ type: "cue", index: MAX_SENTENCE_CUE }).success).toBe(
      true,
    );
  });

  it.each([
    ["one past the cap, which the frame would drop", MAX_SENTENCE_CUE + 1],
    ["a negative index, which the parent never sends", -1],
    ["a fractional index", 1.5],
  ])("rejects a cue with %s", (_name, index) => {
    expect(ParentMessageSchema.safeParse({ type: "cue", index }).success).toBe(false);
  });

  it.each([
    ["an empty scene", { scene: "" }],
    ["a scene past the protocol's bound", { scene: "x".repeat(MAX_SCENE_TEXT_CHARS + 1) }],
    ["a language outside the registry", { lang: "fr" }],
    ["a writing direction outside the two the registry defines", { dir: "auto" }],
    ["an htmlLang too short to be a tag", { htmlLang: "h" }],
    ["a visualId that is not a uuid", { visualId: "step-0" }],
    ["a non-finite font floor", { fontFloorPx: Number.POSITIVE_INFINITY }],
    ["a font floor of zero, which would disable the floor", { fontFloorPx: 0 }],
  ])("rejects %s", (_name, overrides) => {
    expect(ParentMessageSchema.safeParse(render(overrides)).success).toBe(false);
  });
});

describe("child messages", () => {
  it("accepts rendered and render_error, both per visualId", () => {
    expect(parseChildMessage({ type: "rendered", visualId: VISUAL_ID, ms: 12 })).toEqual({
      type: "rendered",
      visualId: VISUAL_ID,
      ms: 12,
    });
    const failed = parseChildMessage({
      type: "render_error",
      visualId: VISUAL_ID,
      line: 4,
      code: "unknown_command",
    });
    expect(failed).toMatchObject({ type: "render_error", line: 4 });
  });

  it("accepts an audit report with or without a visualId, because the HTML path sends neither", () => {
    const report = { scale: 8, renderedNodes: 9, langAttribute: "en", texts: [] };
    expect(parseChildMessage({ type: "audit", report })).not.toBeNull();
    expect(
      parseChildMessage({ type: "audit", report: { ...report, visualId: VISUAL_ID } }),
    ).not.toBeNull();
  });

  it("rejects an audit report whose visualId is present but malformed", () => {
    // Optional must not mean "anything goes when present": a stale-report filter compares this
    // string, and a report carrying junk would never match and so would be silently discarded.
    const report = { scale: 8, renderedNodes: 9, langAttribute: "en", texts: [], visualId: "x" };
    expect(parseChildMessage({ type: "audit", report })).toBeNull();
  });

  it("still drops an unknown type and a non-object", () => {
    expect(parseChildMessage({ type: "patch", lines: [] })).toBeNull();
    expect(parseChildMessage("ready")).toBeNull();
    expect(parseChildMessage(null)).toBeNull();
  });
});
