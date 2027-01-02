// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CAPS } from "../sceneGraph";
import { MAX_SCENE_TEXT_CHARS, isWithinSizeCap, parseCommand } from "./validate";

/**
 * The frame's inbound trust boundary, with no DOM in sight — which is the point: this must be
 * provable without a browser, because it is the half of the bridge Zod does not guard.
 */

function render(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "render",
    visualId: "11111111-2222-4333-8444-555555555555",
    scene: "S flat_vector en\nbox a 10 10 20 20",
    preset: "flat_vector",
    lang: "en",
    htmlLang: "hi-IN",
    dir: "ltr",
    fontFloorPx: 16,
    presets: ["flat_vector", "anim_2d"],
    langs: ["en", "hi"],
    ...overrides,
  };
}

describe("a render command", () => {
  it("is accepted when every field checks out", () => {
    expect(parseCommand(render())).toMatchObject({ type: "render", preset: "flat_vector" });
  });

  it("returns only the checked fields, never the sender's extras", () => {
    // A narrowed payload would carry these into the engine, where the next reader has no reason to
    // expect them. Constructing the command is what keeps that from being possible.
    const parsed = parseCommand(render({ __proto__Pollution: 1, onerror: "alert(1)" }));
    expect(Object.keys(parsed ?? {}).sort()).toEqual([
      "dir",
      "fontFloorPx",
      "htmlLang",
      "lang",
      "langs",
      "preset",
      "presets",
      "scene",
      "type",
      "visualId",
    ]);
  });

  it.each([
    ["no scene", { scene: "" }],
    ["a scene past the protocol's bound", { scene: "x".repeat(MAX_SCENE_TEXT_CHARS + 1) }],
    ["a floor of zero, which would disable R4 silently", { fontFloorPx: 0 }],
    ["a non-finite floor", { fontFloorPx: Number.NaN }],
    ["a floor as a numeric string", { fontFloorPx: "16" }],
    ["a direction outside the two the registry defines", { dir: "auto" }],
    ["an empty preset list, which would reject every header", { presets: [] }],
    ["a preset list that is not a list", { presets: "flat_vector" }],
    ["a preset list with a non-string in it", { presets: ["flat_vector", 7] }],
    ["no visualId, which would make the report unattributable", { visualId: "" }],
  ])("is dropped for %s", (_name, overrides) => {
    expect(parseCommand(render(overrides))).toBeNull();
  });

  it.each([
    ["markup", "<script>"],
    ["a quote that would end an attribute", 'en" onload="'],
    ["a space", "hi IN"],
    ["a bare hyphen", "-"],
    ["something that is not a tag at all", "javascript:alert(1)"],
  ])("is dropped when htmlLang contains %s", (_name, htmlLang) => {
    // It is written straight into a DOM attribute, so the shape check is the only thing between the
    // bridge and `documentElement`.
    expect(parseCommand(render({ htmlLang }))).toBeNull();
  });

  it("accepts the two tags the registry actually uses", () => {
    for (const htmlLang of ["en", "hi-IN"]) {
      expect(parseCommand(render({ htmlLang })), htmlLang).not.toBeNull();
    }
  });
});

describe("the other commands", () => {
  it("accepts pause, resume and a boolean reduced_motion", () => {
    expect(parseCommand({ type: "pause" })).toEqual({ type: "pause" });
    expect(parseCommand({ type: "resume" })).toEqual({ type: "resume" });
    expect(parseCommand({ type: "reduced_motion", on: true })).toEqual({
      type: "reduced_motion",
      on: true,
    });
  });

  it("drops reduced_motion with a truthy non-boolean, rather than coercing it", () => {
    expect(parseCommand({ type: "reduced_motion", on: "yes" })).toBeNull();
    expect(parseCommand({ type: "reduced_motion" })).toBeNull();
  });

  it("drops an unknown type, a non-object and a transferred-looking payload", () => {
    expect(parseCommand({ type: "patch", lines: ["box a 1 1 1 1"] })).toBeNull();
    expect(parseCommand("pause")).toBeNull();
    expect(parseCommand(null)).toBeNull();
    expect(parseCommand(undefined)).toBeNull();
  });
});

describe("a sentence cue", () => {
  it("accepts every index the engine can act on, including both ends", () => {
    expect(parseCommand({ type: "cue", index: 0 })).toEqual({ type: "cue", index: 0 });
    expect(parseCommand({ type: "cue", index: CAPS.maxSentenceCue })).toEqual({
      type: "cue",
      index: CAPS.maxSentenceCue,
    });
  });

  it.each([
    ["one past the engine's cap", CAPS.maxSentenceCue + 1],
    ["a negative index, which the parent is meant never to send", -1],
    ["a fractional index", 2.5],
    ["a non-finite index", Number.NaN],
  ])("drops %s", (_name, index) => {
    expect(parseCommand({ type: "cue", index })).toBeNull();
  });

  it("drops a cue with no index at all, rather than reading it as zero", () => {
    // Zero is a real sentence, so a missing field must not become "fire sentence 0".
    expect(parseCommand({ type: "cue" })).toBeNull();
    expect(parseCommand({ type: "cue", index: "2" })).toBeNull();
  });
});

describe("the size cap", () => {
  it("admits the largest legitimate Hindi render", () => {
    const message = render({ scene: "क".repeat(MAX_SCENE_TEXT_CHARS), lang: "hi" });
    expect(isWithinSizeCap(message)).toBe(true);
    expect(parseCommand(message)).not.toBeNull();
  });

  it("drops an oversized message before looking at its shape", () => {
    expect(parseCommand({ type: "pause", pad: "x".repeat(40_000) })).toBeNull();
  });

  it("drops what it cannot measure", () => {
    const cyclic: Record<string, unknown> = { type: "pause" };
    cyclic.self = cyclic;
    expect(isWithinSizeCap(cyclic)).toBe(false);
    expect(parseCommand(cyclic)).toBeNull();
  });
});
