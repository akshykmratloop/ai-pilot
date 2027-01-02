import { MAX_SCENE_TEXT_CHARS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { parseScene } from "../../../../web/src/board-engine/parser";
import { DRAWN_PRESETS } from "../../../../web/src/board-engine/presets";
import { drawsCommand } from "../../../../web/src/board-engine/renderers/svg";
import { EXAMPLE_DRAWN, EXAMPLE_SKIPPED } from "./prompts/scene";
import { countDrawnLines, extractScene, lintScene } from "./sceneLint";

/**
 * The server's count, checked against the parser that actually draws.
 *
 * `countDrawnLines` is a second reader of the same text, and slice 3's browser run found two blank
 * boards that were both exactly this — two readers of one contract, each tested only against itself.
 * So the cases below do not assert what I think the lint should say: they assert the lint and
 * `parseScene` agree about the same scene, which is the only claim that is worth anything.
 */

const PARSE_OPTIONS = {
  complete: true as const,
  presets: new Set(DRAWN_PRESETS.map((preset) => preset.id)),
  langs: new Set(["en", "hi"]),
};

/** What the engine genuinely renders from a scene: node entries whose command is drawn. */
function enginesDrawnCount(text: string, preset = "flat_vector", lang = "hi"): number {
  const { doc } = parseScene({ text, preset, lang }, PARSE_OPTIONS);
  return doc.entries.filter((entry) => entry.entry === "node" && drawsCommand(entry.command))
    .length;
}

describe("extractScene", () => {
  it("unwraps a fenced reply, with or without a language tag", () => {
    expect(extractScene("```\nbox a 1 2 3 4\n```")).toBe("box a 1 2 3 4");
    expect(extractScene("```scene\nbox a 1 2 3 4\n```")).toBe("box a 1 2 3 4");
    expect(extractScene("```scenescript\nbox a 1 2 3 4\n```")).toBe("box a 1 2 3 4");
  });

  it("normalises CRLF, which a `^S ...$` first-line regex would have failed on", () => {
    expect(extractScene("S doodle en\r\nbox a 1 2 3 4\r\n")).toBe("S doodle en\nbox a 1 2 3 4");
  });

  /**
   * The header's line number decides whether a preset disagreement is reported at all
   * (`entries.ts:69` checks `line === 1`), while the restyle itself applies on any line. One
   * leading blank line is the whole difference, so they are dropped rather than merely ignored.
   */
  it("drops leading blank and comment lines so the header lands on line 1", () => {
    const raw = "\n\n// here goes\nS doodle en\nbox a 1 2 3 4";
    expect(extractScene(raw).split("\n")[0]).toBe("S doodle en");
  });

  it("keeps a comment that is not leading, because the parser ignores it harmlessly", () => {
    expect(extractScene("S doodle en\n// why\nbox a 1 2 3 4")).toContain("// why");
  });
});

describe("lintScene", () => {
  it("passes §3.1's worked scene, and agrees with the parser about why", () => {
    const { text, problems } = lintScene(EXAMPLE_DRAWN, "flat_vector", "hi");
    expect(problems).toEqual([]);
    expect(text).toBe(EXAMPLE_DRAWN);
    expect(countDrawnLines(text)).toBe(enginesDrawnCount(text));
    expect(countDrawnLines(text)).toBeGreaterThan(1);
  });

  /**
   * The counter-example the prompt ships is the exact shape this lint exists for: every line parses,
   * the scene is valid, and one caption is all that reaches the board. The parser is asked too, so
   * this is a measurement of the engine rather than an opinion about the text.
   */
  it("rejects §3.1's chart scene, because only its caption draws", () => {
    const { problems } = lintScene(EXAMPLE_SKIPPED, "data_viz", "en");
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("the board would be blank");
    expect(enginesDrawnCount(EXAMPLE_SKIPPED, "flat_vector", "en")).toBe(1);
  });

  /**
   * The plan said this rule is case-sensitive. `commands.ts:49` lower-cases every command name
   * before it looks anything up, so the engine draws this scene and a case-sensitive lint would have
   * spent a paid repair call and then rejected it.
   */
  it("counts an upper-case scene, because the engine lower-cases before it looks up", () => {
    const shouty = "S flat_vector hi\nBOX a 10 10 20 20\nCIRC b 60 40 8";
    expect(lintScene(shouty, "flat_vector", "hi").problems).toEqual([]);
    expect(countDrawnLines(shouty)).toBe(enginesDrawnCount(shouty));
  });

  it("counts a line whose command is right and whose arguments are not", () => {
    // `parser.ts` skips this as `malformed` while the rest of the scene draws, so rejecting it here
    // would be stricter than the engine. R11 is what catches a scene that parses and teaches nothing.
    const text = "S flat_vector hi\nbox a 10 10 20 20\ncirc b not_a_number";
    expect(lintScene(text, "flat_vector", "hi").problems).toEqual([]);
  });

  it("does not count cue-only lines, in either form", () => {
    expect(countDrawnLines("S flat_vector hi\n@s1\n@12\nbox a 1 2 3 4")).toBe(1);
  });

  it("accepts exactly two drawn lines, the smallest picture that explains anything", () => {
    const text = "S flat_vector hi\nbox a 10 10 20 20\narr l1 a b";
    expect(lintScene(text, "flat_vector", "hi").problems).toEqual([]);
  });

  it("reports an empty reply without inventing a header for it", () => {
    expect(lintScene("   \n\n ", "flat_vector", "hi")).toEqual({
      text: "",
      problems: ["output was empty"],
    });
  });

  it("reports a scene past the stored-text cap", () => {
    const long = `S flat_vector hi\n${"box a 10 10 20 20\n".repeat(400)}`;
    expect(long.length).toBeGreaterThan(MAX_SCENE_TEXT_CHARS);
    expect(lintScene(long, "flat_vector", "hi").problems).toEqual([
      "scene is too long; draw fewer things",
    ]);
  });
});

describe("header reconciliation", () => {
  /**
   * `entries.ts:59-75` applies a recognised preset from the TEXT and only reports the disagreement,
   * saying the producer is the one that reconciles. Proven here against the parser: before
   * normalisation the engine's effective preset follows the model, after it follows the item.
   */
  it("rewrites a disagreeing header instead of rejecting it", () => {
    /* The header must name a preset the renderer HOLDS, or this proves nothing while looking like it
       proves everything: a preset outside `DRAWN_PRESETS` is KEPT rather than applied
       (`entries.ts:61-65`), so the engine would have ignored the model either way. Both halves are
       pinned, because the undrawable id has to keep being undrawable — `doodle` stood here until
       slice 2c drew it, at which point this case silently stopped testing the rule. */
    expect(PARSE_OPTIONS.presets.has("anim_2d")).toBe(true);
    expect(PARSE_OPTIONS.presets.has("motion_graphics")).toBe(false);

    const model = "S anim_2d hi\nbox a 10 10 20 20\ncirc b 60 40 8";
    expect(
      parseScene({ text: model, preset: "flat_vector", lang: "hi" }, PARSE_OPTIONS).doc.preset,
    ).toBe("anim_2d");

    const { text, problems } = lintScene(model, "flat_vector", "hi");
    expect(problems).toEqual([]);
    expect(text.split("\n")[0]).toBe("S flat_vector hi");
    expect(parseScene({ text, preset: "flat_vector", lang: "hi" }, PARSE_OPTIONS).doc.preset).toBe(
      "flat_vector",
    );
  });

  it("rewrites a later S line too, so a mid-scene restyle cannot desync the control", () => {
    const model = "S flat_vector hi\nbox a 10 10 20 20\nS anim_2d hi\ncirc b 60 40 8";
    const { text } = lintScene(model, "flat_vector", "hi");
    expect(text.split("\n").filter((line) => line.startsWith("S "))).toEqual([
      "S flat_vector hi",
      "S flat_vector hi",
    ]);
    expect(parseScene({ text, preset: "flat_vector", lang: "hi" }, PARSE_OPTIONS).doc.preset).toBe(
      "flat_vector",
    );
  });

  /**
   * `motion_graphics` is a legitimate producer value that this renderer does not draw yet — the
   * planner picks from all 35 and only five have presets until 1.8b–d land. The header still names
   * the item's style, because the frame's fallback chain is what substitutes, visibly, and a header
   * quietly rewritten to `flat_vector` would hide which style was actually asked for.
   *
   * It was `whiteboard` until slice 2c shipped the three sketch presets. The id moved rather than
   * the case being dropped: what it tests is that the lint does NOT narrow the header to what the
   * renderer happens to support today, and that claim is only visible through an id it does not.
   */
  it("prepends a header when the model forgot one, naming the style the item claims", () => {
    const { text } = lintScene("box a 10 10 20 20\ncirc b 60 40 8", "motion_graphics", "en");
    expect(text.split("\n")[0]).toBe("S motion_graphics en");
    expect(PARSE_OPTIONS.presets.has("motion_graphics")).toBe(false);
  });

  it("matches a lower-case s header, which the engine also accepts", () => {
    const { text } = lintScene("s anim_2d hi\nbox a 1 2 3 4\ncirc b 6 4 8", "flat_vector", "hi");
    expect(text.split("\n")[0]).toBe("S flat_vector hi");
  });
});
