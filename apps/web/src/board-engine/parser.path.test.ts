// @vitest-environment node
import { LANG_CODES, STYLE_IDS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { parseScene, type ParseOptions } from "./parser";
import { CAPS, type SceneEntry } from "./sceneGraph";

/**
 * What the parser does with a `path` line, now that its `d` is checked against the SVG grammar.
 *
 * Its own file beside `parser.test.ts` for the 200-line cap, and the seam is a real one: everything
 * here is about the one command whose argument reaches the DOM as the model wrote it.
 * `pathData.test.ts` owns the grammar itself; this owns what a bad `d` costs a scene.
 */

const OPTS: ParseOptions = {
  complete: true,
  presets: new Set(STYLE_IDS),
  langs: new Set(LANG_CODES),
};

function parse(text: string) {
  return parseScene({ text, preset: "flat_vector", lang: "en" }, OPTS);
}

function nodeCount(entries: readonly SceneEntry[]): number {
  return entries.filter((entry) => entry.entry === "node").length;
}

describe("a path whose d is not path data", () => {
  /**
   * `malformed`, like a bad coordinate: the command is real and its argument is not. Before this
   * check, `path p "url(#x)"` parsed cleanly, reached the DOM and drew an invisible element — a
   * silent blank shape reported as a success, which is what K3 and G5 are about.
   */
  it("is skipped, and the rest of the scene still draws", () => {
    const result = parse(`S flat_vector en\ncirc c 10 10 5\npath p "url(#x)"\nbox b 20 20 10 10\n`);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]?.reason).toBe("malformed");
    expect(result.skipped[0]?.code).toBe("bad_path");
    expect(nodeCount(result.doc.entries)).toBe(2);
  });

  it("does not take the scene's other paths with it", () => {
    const result = parse(`S flat_vector en\npath a "M0 0 L1 1"\npath b "M0 0 X"\n`);
    expect(result.skipped).toHaveLength(1);
    expect(nodeCount(result.doc.entries)).toBe(1);
  });
});

describe("the compact forms a model actually writes", () => {
  it("accepts a sign and a second decimal point as separators", () => {
    const result = parse(`S flat_vector en\npath p "M10-5L1.5.5"\n`);
    expect(result.skipped).toEqual([]);
    expect(nodeCount(result.doc.entries)).toBe(1);
  });

  it("accepts unseparated arc flags", () => {
    const result = parse(`S flat_vector en\npath q "M0 0 a5 5 0 0110 10"\n`);
    expect(result.skipped).toEqual([]);
    expect(nodeCount(result.doc.entries)).toBe(1);
  });
});

/**
 * The one regression this check accepts, stated and tested rather than discovered — and narrower
 * than it first looked, which is why both halves are here.
 *
 * `boundStrings` cuts at `CAPS.path` graphemes wherever the cut falls. Mid-token, the remainder is
 * not path data and the node is skipped, where the browser used to draw the valid prefix; on a token
 * boundary the shortened path is still valid and still draws. Salvaging the mid-token case would
 * mean drawing an instruction the author never wrote, and 600 graphemes is four times the longest
 * path in §3.1's own examples. Either way the `truncated` repair is filed, which is what lets the
 * 1.8a corpus count cap hits rather than guess at them.
 */
describe("an over-long path", () => {
  it("is skipped when the cut lands mid-token, and says it was truncated", () => {
    // 4 + 11n characters, so the 600th falls inside a segment and leaves a trailing bare `L`.
    const long = `M0 0${" L12.5 12.5".repeat(80)}`;
    expect(long.length).toBeGreaterThan(CAPS.path);
    const result = parse(`S flat_vector en\npath p "${long}"\n`);
    expect(result.skipped[0]?.code).toBe("bad_path");
    expect(result.repairs.some((repair) => repair.kind === "truncated")).toBe(true);
  });

  it("still draws when the cut happens to land on a token boundary", () => {
    // 4 + 5n, so the cut falls between segments and what survives is a shorter, valid path.
    const long = `M0 0${" L1 1".repeat(200)}`;
    const result = parse(`S flat_vector en\npath p "${long}"\n`);
    expect(result.skipped).toEqual([]);
    expect(result.repairs.some((repair) => repair.kind === "truncated")).toBe(true);
    expect(nodeCount(result.doc.entries)).toBe(1);
  });
});
