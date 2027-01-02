// @vitest-environment node
import { describe, expect, it } from "vitest";
import { colourFor, defaultColour } from "./palette";
import { DRAWN_PRESETS, PALETTE_LETTERS } from "./presets/index";
import type { BoardPreset } from "./presets/types";

const FLAT = DRAWN_PRESETS[0] as BoardPreset;
const ANIM = DRAWN_PRESETS[1] as BoardPreset;

describe("colourFor", () => {
  /**
   * The assertion that would have caught the gap this module exists to close: before it, four of
   * the ten letters the tokeniser accepts resolved to nothing, and an element painted with an empty
   * custom property is invisible on a near-black board and reports no error.
   */
  it.each(PALETTE_LETTERS)("resolves %s to a non-empty value", (letter) => {
    const { value } = colourFor(letter, FLAT);
    expect(value).not.toBe("");
    expect(value).not.toBe("var()");
  });

  it.each([
    ["w", "var(--chalk)"],
    ["d", "var(--chalk-dim)"],
    ["y", "var(--accent-1)"],
    ["b", "var(--accent-2)"],
    ["g", "var(--accent-3)"],
    ["r", "var(--accent-4)"],
  ])("maps the shared letter %s to %s", (letter, expected) => {
    expect(colourFor(letter, FLAT)).toEqual({ value: expected, fellBack: false });
  });

  /** §3.1 calls o/p/k "preset extras", so the same letter is allowed to differ between presets. */
  it("reads o, p and k from the preset rather than a shared table", () => {
    expect(colourFor("p", FLAT).value).toBe("var(--accent-2)");
    expect(colourFor("p", ANIM).value).toBe("var(--accent-3)");
  });

  /**
   * `m` must carry its fallback, not a bare `var(--accent-mood)`. Nothing defines that variable
   * until task 4.5, and a bare reference resolves to the empty string.
   */
  it("gives m a fallback so it paints before 4.5 defines the mood accent", () => {
    const { value, fellBack } = colourFor("m", FLAT);
    expect(value).toBe("var(--accent-mood, var(--accent-1))");
    expect(value).toContain(",");
    expect(fellBack).toBe(false);
  });

  it.each([
    ["#abc", "#abc"],
    ["#AABBCC", "#AABBCC"],
    ["#f2c94c", "#f2c94c"],
  ])("passes the model's %s through, since G9 already validated it", (token, expected) => {
    expect(colourFor(token, FLAT)).toEqual({ value: expected, fellBack: false });
  });

  it.each(["z", "q", "chalk", "", "yy", "--accent-1", "red"])(
    "falls back to chalk and reports for %s",
    (token) => {
      expect(colourFor(token, FLAT)).toEqual({ value: "var(--chalk)", fellBack: true });
    },
  );

  /** A prototype key is an ordinary unknown token, not a path into `Object.prototype`. */
  it.each(["__proto__", "constructor", "toString"])("treats %s as an unknown token", (token) => {
    expect(colourFor(token, FLAT).fellBack).toBe(true);
  });

  /** No branch may emit a hex that is not the model's own: `tokens.drift.test.ts` forbids it here. */
  it("never invents a hex of its own", () => {
    for (const letter of PALETTE_LETTERS) {
      expect(colourFor(letter, FLAT).value).not.toMatch(/#[0-9a-f]{3,6}/i);
    }
  });
});

describe("defaultColour", () => {
  /** Declaring no colour is legal in every §3.1 shape row, so this is a default, not a repair. */
  it("is chalk and reports nothing", () => {
    expect(defaultColour()).toEqual({ value: "var(--chalk)", fellBack: false });
  });
});
