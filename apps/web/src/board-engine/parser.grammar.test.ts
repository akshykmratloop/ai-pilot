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
