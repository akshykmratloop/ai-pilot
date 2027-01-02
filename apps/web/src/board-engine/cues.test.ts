// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NO_CUE, cueFor, isCueToken, openScope, parseCue } from "./cues";
import { CAPS } from "./sceneGraph";

describe("isCueToken", () => {
  it.each([
    ["@s0", true],
    ["@2.5", true],
    ["@", false],
    ["s1", false],
    ["box", false],
    ["", false],
  ])("treats %s as a cue token: %s", (token, expected) => {
    expect(isCueToken(token)).toBe(expected);
  });
});

describe("parseCue", () => {
  it.each([
    ["@s0", { at: "sentence", index: 0 }],
    ["@s3", { at: "sentence", index: 3 }],
    ["@s39", { at: "sentence", index: CAPS.maxSentenceCue }],
    ["@0", { at: "second", seconds: 0 }],
    ["@2.5", { at: "second", seconds: 2.5 }],
    ["@60", { at: "second", seconds: CAPS.maxSecondCue }],
  ])("reads %s", (token, expected) => {
    expect(parseCue(token)).toEqual(expected);
  });

  /**
   * Out of range is MALFORMED, not absent. A sentence index past the verb cap has no verb left to
   * trigger and a second past the loop cap sits behind the end of the animation, so either would be
   * a cue that silently never fires — which looks exactly like a cue the engine ignored.
   */
  it.each([
    ["a sentence past the verb cap", "@s40"],
    ["a far-future sentence", "@s100"],
    ["a second past the loop cap", "@61"],
    ["two decimal places, which is over-specified", "@2.55"],
    ["a negative second", "@-1"],
    ["a bare at-sign with a word", "@soon"],
  ])("rejects %s", (_name, token) => {
    expect(parseCue(token)).toBeNull();
  });
});

describe("cue scope (G15)", () => {
  it("applies the open scope to a line with no cue of its own", () => {
    const scope = openScope({ at: "sentence", index: 2 });
    expect(cueFor(scope, null)).toEqual({ at: "sentence", index: 2 });
  });

  it("lets an inline cue override the scope for that line only", () => {
    const scope = openScope({ at: "sentence", index: 2 });
    const inline = { at: "second", seconds: 4 } as const;
    expect(cueFor(scope, inline)).toEqual(inline);
    // The scope is a value, so overriding one line cannot have changed it.
    expect(cueFor(scope, null)).toEqual({ at: "sentence", index: 2 });
  });

  it("leaves a line uncued when nothing is open and nothing is inline", () => {
    expect(cueFor(NO_CUE, null)).toBeNull();
  });

  it("still applies an inline cue with no scope open", () => {
    expect(cueFor(NO_CUE, { at: "sentence", index: 1 })).toEqual({ at: "sentence", index: 1 });
  });

  /** Sentence 0 is falsy. `??` rather than `||` is what keeps `@s0` from falling through. */
  it("does not lose sentence 0 to a falsy check", () => {
    const scope = openScope({ at: "sentence", index: 5 });
    expect(cueFor(scope, { at: "sentence", index: 0 })).toEqual({ at: "sentence", index: 0 });
    expect(cueFor(NO_CUE, { at: "second", seconds: 0 })).toEqual({ at: "second", seconds: 0 });
  });
});
