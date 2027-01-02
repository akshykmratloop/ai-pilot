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

const SVG_STYLE_IDS = STYLE_IDS.filter((id) => STYLE_CATALOG[id].renderer === "svg");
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
  it("accounts for every svg-rendered style, drawn or assigned", () => {
    const accounted = new Set([...DRAWN_IDS, ...Object.keys(NOT_YET_DRAWN)]);
    expect(SVG_STYLE_IDS.filter((id) => !accounted.has(id))).toEqual([]);
  });

  it("never lists an id as both drawn and not yet drawn", () => {
    expect(DRAWN_IDS.filter((id) => id in NOT_YET_DRAWN)).toEqual([]);
  });

  /** An entry left behind by a rename would permanently excuse a style that no longer exists. */
  it("defers only ids the catalog still defines", () => {
    for (const id of Object.keys(NOT_YET_DRAWN)) catalogEntry(id);
  });

  /** Claiming `doodle` here would draw a sketch style with flat geometry and report success. */
  it("claims only styles whose catalog renderer is svg", () => {
    for (const id of DRAWN_IDS) expect(catalogEntry(id)?.renderer).toBe("svg");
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
    // `doodle` is a real catalog style this renderer cannot draw, which is the case that matters:
    // the producer asked for something legitimate and gets a board rather than an exception.
    expect(presetFor("doodle")).toEqual({ preset: FALLBACK_PRESET, fellBack: true });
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
