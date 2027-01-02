// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  BOUNDS,
  CAPS,
  clampNumber,
  objectCountOf,
  type NodeFamily,
  type SceneEntry,
} from "./sceneGraph";

function node(family: NodeFamily, id: string): SceneEntry {
  return {
    entry: "node",
    line: 1,
    family,
    command: "box",
    id,
    numbers: [],
    strings: [],
    color: null,
    anchors: [],
    glyph: null,
    keyword: null,
    options: {},
    cue: null,
  };
}

describe("clampNumber", () => {
  it.each([
    ["inside the range", 40, 40],
    ["below the floor", -10, 0],
    ["above the ceiling", 900, BOUNDS.canvasWidth],
    ["exactly the floor", 0, 0],
    ["exactly the ceiling", BOUNDS.canvasWidth, BOUNDS.canvasWidth],
  ])("clamps a value %s", (_name, value, expected) => {
    expect(clampNumber(value, 0, BOUNDS.canvasWidth)).toBe(expected);
  });

  /**
   * §3.1 says numbers are clamped, but clamping a NaN produces a NaN and clamping an Infinity
   * produces the bound — both of which would be drawn. A non-finite coordinate is a malformed
   * argument, not an out-of-range one, so it is rejected here and the line is skipped rather than
   * silently placed at the edge of the board.
   */
  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
  ])("rejects %s rather than coercing it to a bound", (_name, value) => {
    expect(clampNumber(value, 0, BOUNDS.canvasWidth)).toBeNull();
  });
});

describe("objectCountOf", () => {
  it("counts a layout as one object, however many children it would expand to", () => {
    // The cap would mean something different per preset otherwise: one `flow` with 12 nodes would
    // eat 12 of the 80 while the same picture drawn as free shapes ate 12 too, but a 4-node flow
    // would cost 4 — so a diagram preset would silently get a smaller budget than an illustration.
    const entries = [node("layout", "wc"), node("shape", "sun")];
    expect(objectCountOf(entries)).toEqual({ flat: 2, spatial: 0 });
  });

  it("counts 3D objects against their own budget", () => {
    const entries = [node("object3d", "sph"), node("object3d", "box"), node("shape", "lbl")];
    expect(objectCountOf(entries)).toEqual({ flat: 1, spatial: 2 });
  });

  /** A camera and a light place nothing on the board, so neither spends an object. */
  it("does not charge cameras or lights to either budget", () => {
    const entries = [node("camera", "cam"), node("light", "key"), node("shape", "sun")];
    expect(objectCountOf(entries)).toEqual({ flat: 1, spatial: 0 });
  });

  it("ignores verbs and patches", () => {
    const entries: SceneEntry[] = [
      node("shape", "sun"),
      {
        entry: "verb",
        line: 2,
        verb: "pulse",
        target: "sun",
        args: [],
        cue: null,
        delaySeconds: null,
        durationSeconds: null,
        loop: true,
      },
      { entry: "patch", line: 3, op: "del", id: "sun" },
    ];
    expect(objectCountOf(entries)).toEqual({ flat: 1, spatial: 0 });
  });

  it("counts nothing in an empty document", () => {
    expect(objectCountOf([])).toEqual({ flat: 0, spatial: 0 });
  });
});

/**
 * The caps are read by the parser and asserted by its tests, so a value that drifts out of
 * agreement with the reason it was chosen should fail here rather than quietly widen a gate.
 */
describe("the caps agree with the reasons §3.1 gives for them", () => {
  it("bounds a sentence cue by the verb cap, because a later cue can never fire", () => {
    expect(CAPS.maxSentenceCue).toBe(CAPS.verbs - 1);
  });

  it("keeps the 2D object budget above the 3D one, as §3.1 states (80 / 60)", () => {
    expect(CAPS.objects2d).toBe(80);
    expect(CAPS.objects3d).toBe(60);
    expect(CAPS.objects2d).toBeGreaterThan(CAPS.objects3d);
  });

  it("keeps a label well inside a caption, which is a sentence rather than a word", () => {
    expect(CAPS.label).toBeLessThan(CAPS.caption);
  });

  it("holds the 16:10 canvas §3.1 maps to the viewBox", () => {
    expect(BOUNDS.canvasWidth / BOUNDS.canvasHeight).toBeCloseTo(1.6, 5);
  });
});
