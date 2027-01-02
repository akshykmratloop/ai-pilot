// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isIdToken, isPaletteToken, tokenize, type Token } from "./tokens";

function tokensOf(line: string): Token[] {
  const result = tokenize(line);
  if (!result.ok) throw new Error(`expected ${line} to tokenize, got ${result.failure.code}`);
  return result.tokens;
}

function failureOf(line: string): string {
  const result = tokenize(line);
  if (result.ok) throw new Error(`expected ${line} to fail`);
  return result.failure.code;
}

describe("tokenize", () => {
  it("reads a whole shape line", () => {
    expect(tokensOf('circ co2 22 70 6 "CO₂" d')).toEqual([
      { kind: "word", value: "circ" },
      { kind: "word", value: "co2" },
      { kind: "number", value: 22 },
      { kind: "number", value: 70 },
      { kind: "number", value: 6 },
      { kind: "string", value: "CO₂" },
      { kind: "word", value: "d" },
    ]);
  });

  /**
   * G8, the reason the tokeniser refuses to classify bare words. `y` is both a legal id and the
   * palette's yellow, so deciding here would make it ambiguous in every position instead of none.
   */
  it("leaves bare words unclassified, colour or not", () => {
    expect(tokensOf("circ y 10 10 5")).toEqual([
      { kind: "word", value: "circ" },
      { kind: "word", value: "y" },
      { kind: "number", value: 10 },
      { kind: "number", value: 10 },
      { kind: "number", value: 5 },
    ]);
  });

  /**
   * G7. Without the rule that a leading `+` is a modifier, `+0.5` and `-0.5` tokenise alike and a
   * delay silently becomes a coordinate — the object moves instead of waiting.
   */
  it("separates a delay from a negative number", () => {
    expect(tokensOf("move sun -0.5 +0.5")).toEqual([
      { kind: "word", value: "move" },
      { kind: "word", value: "sun" },
      { kind: "number", value: -0.5 },
      { kind: "delay", seconds: 0.5 },
    ]);
  });

  it("reads duration and loop modifiers", () => {
    expect(tokensOf("pulse leaf ~2 loop")).toEqual([
      { kind: "word", value: "pulse" },
      { kind: "word", value: "leaf" },
      { kind: "duration", seconds: 2 },
      { kind: "loop" },
    ]);
  });

  it("reads an inline cue on a verb line", () => {
    expect(tokensOf("hi wc.1 @s2")).toEqual([
      { kind: "word", value: "hi" },
      { kind: "word", value: "wc.1" },
      { kind: "cue", cue: { at: "sentence", index: 2 } },
    ]);
  });

  it("reads a k=v option", () => {
    expect(tokensOf("3d sph earth 0 0 0 4 spin=0.3")).toContainEqual({
      kind: "option",
      key: "spin",
      value: "0.3",
    });
  });

  /**
   * The case that decides where quote tracking lives. A Hindi caption may legitimately contain a
   * `~`, a `+` or an `=`; classifying inside a quoted run would read `~40` as a duration, drop the
   * caption and animate nothing.
   */
  it("keeps a quoted string whole, modifiers and spaces included", () => {
    expect(tokensOf('cap "तापमान ~40 डिग्री = गर्म +बहुत"')).toEqual([
      { kind: "word", value: "cap" },
      { kind: "string", value: "तापमान ~40 डिग्री = गर्म +बहुत" },
    ]);
  });

  it("keeps a quoted number a string, so a label of digits is not a coordinate", () => {
    expect(tokensOf('txt n 10 10 "12"')).toContainEqual({ kind: "string", value: "12" });
  });

  it("keeps an empty quoted label as a token rather than dropping it", () => {
    expect(tokensOf('txt n 10 10 ""')).toContainEqual({ kind: "string", value: "" });
  });

  it("ignores runs of whitespace between tokens", () => {
    expect(tokensOf("  box   a    1  ")).toEqual([
      { kind: "word", value: "box" },
      { kind: "word", value: "a" },
      { kind: "number", value: 1 },
    ]);
  });

  it("returns no tokens for a blank line", () => {
    expect(tokensOf("   ")).toEqual([]);
  });

  it.each([
    ["an unterminated quote", 'cap "never closed', "unterminated_string"],
    ["a cue out of range", "hi a @s40", "bad_cue"],
    ["a delay that is not a number", "pop a +soon", "bad_modifier"],
    ["a duration that is not a number", "pop a ~soon", "bad_modifier"],
    ["a duration past the time bound", "pop a ~900", "bad_modifier"],
    ["an option with a numeric key", "mod a 3=4", "bad_modifier"],
    ["an option with no value", "mod a spin=", "bad_modifier"],
  ])("rejects %s as %s", (_name, line, code) => {
    expect(failureOf(line)).toBe(code);
  });
});

describe("isIdToken (G2, G3)", () => {
  it.each([
    ["a plain id", "sun", true],
    ["digits and underscores after a letter", "co2_a", true],
    ["child addressing", "wc.0", true],
    ["a named child", "wc.node_a", true],
    ["twelve characters", "abcdefghijkl", true],
    ["thirteen characters", "abcdefghijklm", false],
    ["a leading digit", "1st", false],
    ["a leading underscore", "_x", false],
    ["an empty string", "", false],
    ["uppercase", "Sun", false],
    ["a hyphen", "sun-ray", false],
  ])("treats %s as an id: %s", (_name, value, expected) => {
    expect(isIdToken(value)).toBe(expected);
  });

  /**
   * The reason G3 takes §3.8's letter-initial rule over §3.1's looser one. These are the keys that
   * poison a plain object used as an id map; requiring a leading letter rejects two of them outright
   * and `parser.ts` uses a `Map` so the third cannot reach a prototype either.
   */
  it.each(["__proto__", "_proto_", "constructor", "prototype"])(
    "is not fooled into accepting %s as a bare id",
    (value) => {
      // `constructor` and `prototype` are letter-initial and within 12 characters, so the pattern
      // alone does NOT reject them — which is exactly why the id map is a Map and not an object.
      const accepted = isIdToken(value);
      expect(accepted).toBe(value === "constructor" || value === "prototype");
      expect(isIdToken("__proto__")).toBe(false);
    },
  );
});

describe("isPaletteToken (G8, G9)", () => {
  it.each(["w", "d", "y", "b", "g", "r", "o", "p", "k", "m"])("accepts the %s token", (token) => {
    expect(isPaletteToken(token)).toBe(true);
  });

  it.each([
    ["three-digit hex", "#abc", true],
    ["six-digit hex", "#a1b2c3", true],
    ["uppercase hex", "#ABC", true],
    ["four-digit hex", "#abcd", false],
    ["hex with no hash", "abc123", false],
    ["a non-hex letter", "#abg", false],
    ["a two-letter word", "sun", false],
  ])("treats %s as a colour: %s", (_name, value, expected) => {
    expect(isPaletteToken(value)).toBe(expected);
  });
});
