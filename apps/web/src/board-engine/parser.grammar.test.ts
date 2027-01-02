// @vitest-environment node
import { LANG_CODES, STYLE_IDS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { parseScene, type ParseOptions } from "./parser";
import type { SceneEntry } from "./sceneGraph";

/**
 * Companion to `parser.test.ts`, split from it for the 200-line cap. That file holds §3.1's
 * worked example scenes and the four tolerance properties; this one holds the grammar decisions
 * that only show up across a whole document, and the never-throws matrix.
 *
 * The valid sets arrive as OPTIONS, never as a runtime import: `@aipilot/protocol` pulls in Zod and
 * everything in this directory is compiled into the sandbox bundle (§3.11). The tests may import it
 * because they run in node, not in the frame — `importHygiene.test.ts` is what holds the line.
 */
const OPTS: ParseOptions = {
  complete: true,
  presets: new Set(STYLE_IDS),
  langs: new Set(LANG_CODES),
};

function parse(text: string, over: Partial<ParseOptions> = {}, preset = "flat_vector") {
  return parseScene({ text, preset, lang: "en" }, { ...OPTS, ...over });
}

function counts(entries: readonly SceneEntry[]) {
  return {
    nodes: entries.filter((entry) => entry.entry === "node").length,
    verbs: entries.filter((entry) => entry.entry === "verb").length,
  };
}

describe("grammar decisions that only show up across a whole document", () => {
  /** G5: `del` is a timeline entry, so the node is still drawn before that point. */
  it("keeps a deleted node in the entry list rather than removing it", () => {
    const result = parse("S flat_vector en\ncirc c 10 10 5\ndel c\n");
    expect(counts(result.doc.entries).nodes).toBe(1);
    expect(result.doc.entries.some((e) => e.entry === "patch" && e.op === "del")).toBe(true);
  });

  /** G16: because `del` frees the id, re-adding it afterwards is legal. */
  it("allows an id to be re-used after it is deleted", () => {
    const result = parse("S flat_vector en\ncirc c 10 10 5\ndel c\ncirc c 20 20 5\n");
    expect(counts(result.doc.entries).nodes).toBe(2);
    expect(result.skipped).toEqual([]);
  });

  it("rejects a duplicate id while the first is still alive", () => {
    const result = parse("S flat_vector en\ncirc c 10 10 5\ncirc c 20 20 5\n");
    expect(counts(result.doc.entries).nodes).toBe(1);
    expect(result.skipped[0]?.code).toBe("duplicate_id");
  });

  /** G17: a layout is ONE object, however many children it expands to. */
  it("charges a layout one object against the cap", () => {
    const result = parse(`S flowchart en\nflow wc "A|B|C|D|E|F|G|H" 0 0 10 10\n`, {}, "flowchart");
    expect(counts(result.doc.entries).nodes).toBe(1);
  });

  /** G15: a cue alone opens a scope, a trailing cue overrides it for that line. */
  it("applies an open cue scope and lets a trailing cue override it", () => {
    const result = parse("S flat_vector en\ncirc c 10 10 5\n@s2\npulse c\nglow c @s5\n");
    const verbs = result.doc.entries.filter((e) => e.entry === "verb");
    expect(verbs[0]?.entry === "verb" && verbs[0].cue).toEqual({ at: "sentence", index: 2 });
    expect(verbs[1]?.entry === "verb" && verbs[1].cue).toEqual({ at: "sentence", index: 5 });
  });

  /**
   * G3 and the reason the id map is a `Map`. `constructor` passes the id pattern, so an object here
   * would reach `Object.prototype` and report a duplicate that was never declared. `code` is
   * asserted NOT to be "exception", which proves the normal path handled it rather than the
   * catch-all.
   */
  it.each(["constructor", "prototype", "tostring"])("handles %s as an ordinary id", (id) => {
    const result = parse(`S flat_vector en\ncirc ${id} 10 10 5\npulse ${id}\n`);
    expect(counts(result.doc.entries)).toEqual({ nodes: 1, verbs: 1 });
    expect(result.skipped).toEqual([]);
  });

  it("rejects __proto__ at the pattern, before the map is ever consulted", () => {
    const result = parse("S flat_vector en\ncirc __proto__ 10 10 5\n");
    expect(counts(result.doc.entries).nodes).toBe(0);
    expect(result.skipped[0]?.code).not.toBe("exception");
  });
});

describe("parseScene never throws", () => {
  it.each([
    ["an empty document", ""],
    ["only a newline", "\n"],
    ["only whitespace", "   \n\t\n"],
    ["no header at all", "circ c 10 10 5\n"],
    ["a header with no preset", "S\n"],
    ["an unterminated quote", 'S flat_vector en\ncap "never closed\n'],
    ["a line of only modifiers", "S flat_vector en\n~2 loop\n"],
    ["a very long junk line", `S flat_vector en\n${"x".repeat(5000)}\n`],
  ])("survives %s", (_name, text) => {
    expect(() => parse(text)).not.toThrow();
  });

  it("records an unknown producer preset on line 0, where there is no line to blame", () => {
    const result = parseScene({ text: "circ c 10 10 5\n", preset: "nonsense", lang: "en" }, OPTS);
    expect(result.repairs[0]).toMatchObject({ line: 0, kind: "header_mismatch" });
  });
});

/**
 * Three defects that SHIPPED in slice 1 and were found by the slice-2 plan review. All three share
 * one cause: `checkSlots` did the optional-slot walk and then discarded what it learned, so the node
 * builder had to re-guess by fixed index and every word-kind token fell on the floor.
 *
 * Slice 1's tests asserted node counts and strings and never once asserted an anchor, a colour or a
 * clamped coordinate — which is why a scene could report 9 nodes, 1 verb and 0 skips while the
 * arrows did not know what they joined.
 */
describe("what the slot walk learns must reach the node", () => {
  it("keeps an arrow's anchors, so it knows what it connects (G12)", () => {
    const result = parse('S flat_vector en\narr l1 sun leaf "light" y\n');
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.anchors).toEqual(["sun", "leaf"]);
  });

  it("keeps a coordinate-pair anchor as written", () => {
    const result = parse("S flat_vector en\narr l1 10,20 leaf\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.anchors).toEqual(["10,20", "leaf"]);
  });

  it("keeps an ico's stencil glyph (G13)", () => {
    const result = parse("S flat_vector en\nico s 22 18 sun 14\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.glyph).toBe("sun");
  });

  it("keeps the variant keyword of every command that has one", () => {
    const cases: Array<[string, string]> = [
      ["3d sph earth 0 0 0 4", "sph"],
      ['chart r bar 1 2 3 4 "A:1"', "bar"],
      ["sim s pendulum", "pendulum"],
    ];
    for (const [line, expected] of cases) {
      const result = parse(`S flat_vector en\n${line}\n`);
      const node = result.doc.entries.find((e) => e.entry === "node");
      expect(node?.entry === "node" && node.keyword).toBe(expected);
    }
  });

  /**
   * The case the review found in §3.1's flagship scene: `arr l2 co2 leaf d` omits its optional label,
   * so the colour sits where the label would have been. Reading `args[slots.indexOf("color")]` found
   * `undefined` and three of that scene's four arrows drew in fallback chalk.
   */
  it.each([
    ["an arrow with its label omitted", "arr l1 co2 leaf d", "d"],
    ["an arrow with both present", 'arr l1 co2 leaf "x" b', "b"],
    ["a circle with its label omitted", "circ c 10 10 5 b", "b"],
    ["a circle with both present", 'circ c 10 10 5 "CO₂" d', "d"],
    ["a box with its label omitted", "box a 1 2 3 4 g", "g"],
    ["a hex colour", "circ c 10 10 5 #a1b2c3", "#a1b2c3"],
  ])("keeps the colour of %s", (_name, line, expected) => {
    const result = parse(`S flat_vector en\n${line}\n`);
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.color).toBe(expected);
  });

  it("reports no colour when the command declares none", () => {
    const result = parse("S flat_vector en\nico s 22 18 sun 14\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.color).toBeNull();
  });
});

/** §3.1's third tolerance property. `clampNumber` shipped unit-tested and with no caller. */
describe("numbers are clamped, not passed through", () => {
  it("clamps a 2D coordinate past the canvas and reports a repair", () => {
    const result = parse("S flat_vector en\nbox a 999 999 500 500\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.numbers).toEqual([160, 160, 160, 160]);
    expect(result.repairs.some((r) => r.kind === "clamped")).toBe(true);
    expect(result.skipped).toEqual([]);
  });

  it("clamps a negative coordinate", () => {
    const result = parse("S flat_vector en\nbox a -900 -900 5 5\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.numbers.slice(0, 2)).toEqual([-160, -160]);
  });

  it("leaves an in-range coordinate alone and reports nothing", () => {
    const result = parse("S flat_vector en\nbox a 10 20 30 40\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.numbers).toEqual([10, 20, 30, 40]);
    expect(result.repairs).toEqual([]);
  });

  it("gives a 3D object the world bound, not the 2D canvas", () => {
    const result = parse("S flat_vector en\n3d sph earth 300 -300 0 4\n");
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.numbers.slice(0, 3)).toEqual([200, -200, 0]);
  });
});
