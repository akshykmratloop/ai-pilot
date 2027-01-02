// @vitest-environment node
import { BOARD_TOKENS } from "@/design/tokens";
import { STYLE_CATALOG, STYLE_IDS, type StyleId } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { VERBS } from "../commandTable";
import { SHIPPED_VERBS } from "../tween/verbs";
import { BOARD_VARS, DRAWN_PRESETS, FALLBACK_PRESET, NOT_YET_DRAWN, presetFor } from "./index";

/**
 * The seam that keeps the board's own preset table honest against `STYLE_CATALOG`.
 *
 * The board cannot import the catalog at runtime (Zod on the barrel's first line, 120 KB gzip
 * budget — `importHygiene.test.ts`), so it duplicates the ID SET. This test runs in NODE, not in the
 * frame, so it may import both sides and reconcile them. Without it a renamed style is a blank
 * board; with it, a renamed style is a failing test.
 */

/**
 * Both renderers this slice ships, which is the set `NOT_YET_DRAWN` has to account for.
 *
 * It was `renderer === "svg"` alone until slice 2c: with the sketch renderer landed, a style whose
 * catalog renderer is `"sketch"` is as drawable as an svg one, and leaving it out of the completeness
 * check would let a fourth sketch style appear in the catalog and be accounted for by neither map.
 */
const DRAWABLE_STYLE_IDS = STYLE_IDS.filter(
  (id) => STYLE_CATALOG[id].renderer === "svg" || STYLE_CATALOG[id].renderer === "sketch",
);
const DRAWN_IDS = DRAWN_PRESETS.map((preset) => preset.id);

/** Narrow a board-side string to a catalog key, failing loudly rather than casting. */
function catalogEntry(id: string) {
  const record = STYLE_CATALOG[id as StyleId];
  expect(record, `"${id}" is not in STYLE_CATALOG`).toBeDefined();
  return record;
}

describe("the board's preset ids agree with STYLE_CATALOG", () => {
  it("claims only ids the catalog defines", () => {
    for (const id of DRAWN_IDS) expect(STYLE_IDS).toContain(id);
  });

  /** The direction that matters most: a style nobody draws must be recorded, not discovered. */
  it("accounts for every svg- and sketch-rendered style, drawn or assigned", () => {
    const accounted = new Set([...DRAWN_IDS, ...Object.keys(NOT_YET_DRAWN)]);
    expect(DRAWABLE_STYLE_IDS.filter((id) => !accounted.has(id))).toEqual([]);
  });

  it("never lists an id as both drawn and not yet drawn", () => {
    expect(DRAWN_IDS.filter((id) => id in NOT_YET_DRAWN)).toEqual([]);
  });

  /** An entry left behind by a rename would permanently excuse a style that no longer exists. */
  it("defers only ids the catalog still defines", () => {
    for (const id of Object.keys(NOT_YET_DRAWN)) catalogEntry(id);
  });

  it("claims only styles one of this slice's two renderers can draw", () => {
    for (const id of DRAWN_IDS) expect(["svg", "sketch"]).toContain(catalogEntry(id)?.renderer);
  });

  /**
   * The assertion slice 2c exists to make, in BOTH directions — the single check that `sketch` is not
   * merely a field somebody set.
   *
   * Until this slice the rule was "every claimed style's renderer is `svg`", which was true and
   * useless the moment a sketch style was claimed: weakening it to "svg or sketch" would let
   * `doodle` ship with `sketch: null`, draw R2's exact straight-edged geometry, and report success.
   * The catalog's `renderer` and the preset's `sketch` are two descriptions of the same decision, so
   * they are compared rather than both trusted.
   *
   * A false negative (sketch renderer, `sketch: null`) is flat geometry sold as hand-drawn. A false
   * positive (svg renderer, a `RoughStyle`) is the reference flat look quietly redrawn by hand — and
   * that one would also break `render.test.ts`'s "no element attribute changed" restyle assertion,
   * at a distance, with nothing naming this table.
   */
  it("carries a RoughStyle if and only if the catalog calls the style sketch-rendered", () => {
    for (const preset of DRAWN_PRESETS) {
      const sketchRendered = catalogEntry(preset.id)?.renderer === "sketch";
      expect(preset.sketch !== null, `${preset.id} renderer vs sketch`).toBe(sketchRendered);
    }
  });

  /** This slice has no layout engine, so a claimed layout style would silently lose its layout. */
  it("claims only styles with no layout, because R2 has no layout engine", () => {
    for (const id of DRAWN_IDS) expect(catalogEntry(id)?.layout).toBeNull();
  });
});

describe("the preset table's colour names agree with the design system", () => {
  /**
   * `BOARD_VARS` is spelled out in `types.ts` for the same Zod reason, so this is the only place the
   * two can be compared. A rename in `design/tokens.ts` fails here instead of painting an element
   * with an empty custom property, which on a near-black board is invisible and reports nothing.
   */
  it("lists exactly the board tokens tokens.ts defines", () => {
    expect([...BOARD_VARS].sort()).toEqual(Object.keys(BOARD_TOKENS).sort());
  });

  it("aliases o, p and k onto real board tokens", () => {
    for (const preset of DRAWN_PRESETS) {
      for (const [letter, variable] of Object.entries(preset.extras)) {
        expect(BOARD_TOKENS, `${preset.id} maps ${letter} to ${variable}`).toHaveProperty(variable);
      }
    }
  });
});

describe("presetFor", () => {
  it("returns a claimed preset without falling back", () => {
    expect(presetFor("flat_vector")).toEqual({ preset: DRAWN_PRESETS[0], fellBack: false });
  });

  it("falls back and says so for a style it does not draw", () => {
    // `motion_graphics` is a real catalog style this slice does not draw (`NOT_YET_DRAWN`, 1.8d),
    // which is the case that matters: the producer asked for something legitimate and gets a board
    // rather than an exception. It was `doodle` until slice 2c drew `doodle` — a test whose subject
    // becomes supported is a test that silently stops covering anything, so it moved rather than
    // being deleted.
    expect(presetFor("motion_graphics")).toEqual({ preset: FALLBACK_PRESET, fellBack: true });
  });

  it("falls back for a string that is not a style at all", () => {
    expect(presetFor("__proto__").fellBack).toBe(true);
    expect(presetFor("").fellBack).toBe(true);
  });

  /** The two presets must actually differ, or `render.test.ts` cannot prove a restyle repaints. */
  it("holds presets that differ in at least one root variable", () => {
    const [first, second] = DRAWN_PRESETS;
    expect(first?.strokeUnits).not.toBe(second?.strokeUnits);
  });
});

describe("every preset's enter verb", () => {
  /**
   * Pinned on both sides, because the two failures look completely different.
   *
   * A verb outside the GRAMMAR is a preset naming something §3.1 does not define, which no later
   * slice will ever implement. A verb the grammar defines but the tween core does not SHIP — `morph`
   * and `flow` are both deferred — is a silent no-enter: `writerFor` returns null, the driver drops
   * the track, and the board never animates, which is indistinguishable from a scene with no verbs.
   */
  it("is a verb §3.1 defines", () => {
    for (const preset of DRAWN_PRESETS) {
      expect([...VERBS.keys()], preset.id).toContain(preset.enterVerb);
    }
  });

  it("is a verb the tween core has a writer for", () => {
    for (const preset of DRAWN_PRESETS) {
      expect(SHIPPED_VERBS, preset.id).toContain(preset.enterVerb);
    }
  });
});
