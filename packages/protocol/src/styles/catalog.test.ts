import { describe, expect, it } from "vitest";
import {
  DEFAULT_STYLE,
  HONESTY,
  INTERACTIONS,
  LAYOUT_IDS,
  MAX_DIRECTION_CHARS,
  PHASE1_PATHS,
  RENDERERS,
  STYLE_CATALOG,
  STYLE_IDS,
  StyleIdSchema,
  ZOOM_KINDS,
  stylesNeedingANote,
  stylesWithANote,
} from "./index";

/**
 * The hand-written `STYLE_IDS` tuple is what gives every consumer a 35-member union instead of
 * `string`. Duplicating the ids is only safe while these assertions hold, so this block is the
 * price of the type, not a formality.
 */
describe("the id tuple cannot drift from the records", () => {
  it("has a record for every id, in the same order", () => {
    expect(Object.keys(STYLE_CATALOG)).toEqual([...STYLE_IDS]);
  });

  it("files every record under its own id", () => {
    for (const id of STYLE_IDS) {
      expect(STYLE_CATALOG[id]?.id, `${id} is filed under the wrong key`).toBe(id);
    }
  });

  // `Object.fromEntries` needs a cast to key the catalog by the union, and a cast is exactly
  // where a missing style would stop being a compile error. This is that check, at runtime.
  it("leaves no id pointing at nothing", () => {
    for (const id of STYLE_IDS) {
      expect(STYLE_CATALOG[id], `${id} is in the tuple with no record behind it`).toBeDefined();
    }
  });

  it("refuses to be mutated", () => {
    expect(Object.isFrozen(STYLE_CATALOG)).toBe(true);
  });
});

describe("StyleIdSchema", () => {
  it("accepts every catalog id", () => {
    for (const id of STYLE_IDS) expect(StyleIdSchema.parse(id)).toBe(id);
  });

  // The near-misses a model actually writes. Each must be rejected here so that the
  // normaliser, not the schema, is what decides whether to rescue them.
  it("rejects a near-miss rather than guessing", () => {
    for (const wrong of ["flat-vector", "Flat_Vector", "flatvector", " flat_vector", ""]) {
      expect(StyleIdSchema.safeParse(wrong).success, `${JSON.stringify(wrong)}`).toBe(false);
    }
  });

  it("names a real style as the default", () => {
    expect(STYLE_IDS).toContain(DEFAULT_STYLE);
    // The default has to draw on the path Phase 1 ships, or a fallback is a blank board.
    expect(STYLE_CATALOG[DEFAULT_STYLE]?.phase1).toBe("scene");
    expect(STYLE_CATALOG[DEFAULT_STYLE]?.renderer).toBe("svg");
  });
});

/**
 * `direction` is the field that makes the 35 styles different from each other on the HTML path.
 * If these ever collapse to one sentence repeated, the catalog still passes every other test in
 * this package while the product draws one style 35 times — so "distinct" is the real assertion
 * and the rest are bounds.
 */
describe("every style says how it should look", () => {
  it("gives all 35 a non-empty direction within bounds", () => {
    for (const id of STYLE_IDS) {
      const direction = STYLE_CATALOG[id]?.direction ?? "";
      expect(direction.trim().length, `${id} has no direction`).toBeGreaterThan(0);
      expect(direction.length, `${id} direction is too long`).toBeLessThanOrEqual(
        MAX_DIRECTION_CHARS,
      );
      expect(direction, `${id} direction is padded`).toBe(direction.trim());
    }
  });

  it("gives no two styles the same direction", () => {
    const directions = STYLE_IDS.map((id) => STYLE_CATALOG[id]?.direction.toLowerCase());
    expect(new Set(directions).size).toBe(35);
  });

  // Prompt input, like `bestFor` — not UI copy, which is why it is not `Localized`. Devanagari
  // here would mean someone mistook it for something a student reads.
  it("keeps direction in English, because it is prompt input", () => {
    for (const id of STYLE_IDS) {
      expect(STYLE_CATALOG[id]?.direction, `${id} direction is not plain English`).toMatch(
        /^[\x20-\x7E]+$/,
      );
    }
  });
});

describe("record fields are drawn from the declared sets", () => {
  it("uses only known renderers, layouts, interactions, zooms, honesty and paths", () => {
    for (const id of STYLE_IDS) {
      const style = STYLE_CATALOG[id];
      expect(RENDERERS, `${id} renderer`).toContain(style?.renderer);
      expect(INTERACTIONS, `${id} interaction`).toContain(style?.interaction);
      expect(ZOOM_KINDS, `${id} zoom`).toContain(style?.zoom);
      expect(HONESTY, `${id} honesty`).toContain(style?.honesty);
      expect(PHASE1_PATHS, `${id} phase1`).toContain(style?.phase1);
      if (style?.layout !== null) expect(LAYOUT_IDS, `${id} layout`).toContain(style?.layout);
    }
  });

  /**
   * `photorealistic_cinematic` is `renderer: "cinematic3d"`, so it slips past every assertion
   * written as `renderer === "three"` — including the Phase-1 path check in `styles.test.ts` —
   * despite being one of the five styles that actually go down `html_three`. The rule belongs
   * to the path, not to one renderer's name.
   */
  it("holds every html_three style to the 3D path's rules, cinematic3d included", () => {
    const onThreePath = STYLE_IDS.filter((id) => STYLE_CATALOG[id]?.phase1 === "html_three");
    expect(onThreePath).toContain("photorealistic_cinematic");
    for (const id of onThreePath) {
      expect(["three", "cinematic3d"], `${id} renderer`).toContain(STYLE_CATALOG[id]?.renderer);
      expect(STYLE_CATALOG[id]?.zoom, `${id} zoom`).toBe("camera");
    }
  });
});

/**
 * E5 is two conditions, not one: surface every dishonest honesty value AND every note. Four
 * records are honest and still carry a caveat, so a picker built on `stylesNeedingANote()`
 * alone would drop them.
 */
describe("notes and honesty are separate questions", () => {
  it("finds more notes than dishonest styles", () => {
    expect(stylesWithANote()).toHaveLength(11);
    expect(stylesNeedingANote()).toHaveLength(7);
  });

  it("includes the four honest styles that still carry a caveat", () => {
    const honestWithNote = stylesWithANote()
      .filter((style) => style.honesty === "true")
      .map((style) => style.id)
      .sort();
    expect(honestWithNote).toEqual([
      "anim_3d",
      "comic_strip",
      "hybrid_storytelling",
      "kinetic_typography",
    ]);
  });

  it("covers every dishonest style with a note too", () => {
    const withNote = new Set(stylesWithANote().map((style) => style.id));
    for (const style of stylesNeedingANote()) {
      expect(withNote.has(style.id), `${style.id} is not honest and has no note`).toBe(true);
    }
  });
});
