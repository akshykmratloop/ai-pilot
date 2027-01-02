import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { presetFor } from "./presets/index";
import { render, type RenderResult } from "./render";
import { SHIPPED_VERBS } from "./tween/verbs";

/**
 * The preset's default enter (§3.1: "each preset defines a default enter verb").
 *
 * Its own file rather than a block in `render.nodes.test.ts`, which is at 108 code lines against a
 * 200 cap and is about addressing rather than arrival.
 */

/**
 * `motion_graphics` is in the catalog the real caller passes but is NOT one this renderer draws yet.
 *
 * It was `doodle` until slice 2c drew `doodle`, at which point the fallback case below stopped
 * testing a fallback and started asserting that a supported preset was unsupported. The id moved
 * rather than the test being deleted: `NOT_YET_DRAWN` still owns three layout-free SVG styles, so the
 * case is as real as it was.
 */
const PRESETS = new Set(["flat_vector", "anim_2d", "motion_graphics"]);
const LANGS = new Set(["en", "hi"]);

function draw(text: string): RenderResult {
  const { doc } = parseScene(
    { text, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  return render(document, doc);
}

function enterNames(result: RenderResult): string[] {
  return result.enters.map((entered) => `${entered.verb.verb} ${entered.verb.target}`);
}

describe("the default enter", () => {
  it("gives every drawn node the opening preset's verb", () => {
    const result = draw(`S flat_vector en\ncirc a 80 50 10\nbox b 10 10 40 20 "B"`);
    expect(enterNames(result)).toEqual(["fade a", "fade b"]);
  });

  it("follows the preset, so the motion style arrives differently", () => {
    const result = draw(`S anim_2d en\ncirc a 80 50 10`);
    expect(enterNames(result)).toEqual(["pop a"]);
  });

  it("is suppressed by an explicit verb on that node, and only that node", () => {
    // Two animations on one attribute is the case D7 names: a scene that writes `fade sun` must get
    // one arrival, not an enter competing with the verb it asked for.
    const result = draw(`S flat_vector en\ncirc a 80 50 10\ncirc b 20 50 10\npulse a ~2`);
    expect(enterNames(result)).toEqual(["fade b"]);
  });

  it("is suppressed even when the explicit verb could not be bound", () => {
    // The author wrote a verb for `p`; that it needs a centre `path` has not got is a separate
    // report. Adding an arrival they did not ask for would be the engine overruling the document.
    const result = draw(`S flat_vector en\npath p "M10 10 L50 50"\nspin p ~2`);
    expect(result.unrendered.at(-1)?.reason).toBe("no_target");
    expect(result.enters).toHaveLength(0);
  });

  it("skips a node the enter verb cannot animate, in silence", () => {
    /*
     * `pop` turns and scales, so it needs a rotation origin `path` does not declare.
     *
     * Silence is the point: `unrendered` says which of the MODEL's lines produced nothing, and this
     * default has no line. Reporting it would blame the author for a verb they never wrote — and
     * `repairService` reads that list, so it would also ask a model to fix a scene that is correct.
     */
    const result = draw(`S anim_2d en\npath p "M10 10 L50 50"\ncirc a 80 50 10`);
    expect(enterNames(result)).toEqual(["pop a"]);
    expect(result.unrendered).toHaveLength(0);
  });

  it("carries no cue, no delay and no loop, so the board arrives at t=0", () => {
    // A node under `@s3` still DRAWS at t=0 (D11), so gating its arrival on a cue would leave the
    // opening frame an incomplete picture — R11's failure wearing a feature's clothes.
    const result = draw(`S flat_vector en\n@s3\ncirc a 80 50 10`);
    const [entered] = result.enters;
    expect(entered?.verb).toMatchObject({
      cue: null,
      delaySeconds: null,
      durationSeconds: null,
      loop: false,
      line: 0,
    });
  });

  it("is not counted among the verbs the scene asked for", () => {
    // `verbs` and `unrendered` are a pair a repair reads; an enter belongs to neither.
    const result = draw(`S flat_vector en\ncirc a 80 50 10`);
    expect(result.verbs).toHaveLength(0);
    expect(result.enters).toHaveLength(1);
  });

  it("enters a node the fallback preset drew, not one the unknown style implied", () => {
    const result = draw(`S motion_graphics en\ncirc a 80 50 10`);
    expect(result.fellBack).toBe(true);
    expect(enterNames(result)).toEqual([`${presetFor("flat_vector").preset.enterVerb} a`]);
  });
});

describe("every preset's enter verb", () => {
  /**
   * A typo here is a silent no-enter: `writerFor` returns null, the driver drops the track, and the
   * board simply never animates — which looks exactly like a board with no verbs in it.
   */
  it("is a verb the tween core actually ships", () => {
    for (const id of ["flat_vector", "anim_2d"]) {
      expect(SHIPPED_VERBS, id).toContain(presetFor(id).preset.enterVerb);
    }
  });
});
