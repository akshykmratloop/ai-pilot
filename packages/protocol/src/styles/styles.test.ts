import { describe, expect, it } from "vitest";
import { LANG_CODES } from "../language";
import {
  STYLE_CATALOG,
  STYLE_GROUPS,
  STYLE_IDS,
  StyleChoiceSchema,
  stylesInGroup,
  stylesNeedingANote,
  styleHintsForPlanner,
} from "./index";

/** The owner gave an exact list. These two numbers are the contract (E1). */
describe("the owner's 35 styles", () => {
  it("has exactly 35 styles in exactly 7 groups", () => {
    expect(STYLE_IDS).toHaveLength(35);
    expect(STYLE_GROUPS).toHaveLength(7);
  });

  it("has no duplicate ids", () => {
    expect(new Set(STYLE_IDS).size).toBe(35);
  });

  it("keeps the owner's grouping and counts", () => {
    const counts = Object.fromEntries(
      STYLE_GROUPS.map((group) => [group, stylesInGroup(group).length]),
    );
    expect(counts).toEqual({
      illustration: 5,
      animation: 7,
      diagram: 7,
      graphics_data: 5,
      interactive: 4,
      realistic: 2,
      bonus: 5,
    });
  });

  it("places every style in the group its own record names", () => {
    for (const id of STYLE_IDS) {
      const style = STYLE_CATALOG[id];
      expect(style).toBeDefined();
      expect(stylesInGroup(style!.group).map((s) => s.id)).toContain(id);
    }
  });
});

describe("style records", () => {
  it("labels every style in every language", () => {
    for (const id of STYLE_IDS) {
      for (const lang of LANG_CODES) {
        const label = STYLE_CATALOG[id]?.label[lang];
        expect(label, `${id} has no ${lang} label`).toBeTruthy();
      }
    }
  });

  // E2: the planner can only pick well if every style says what it is good for.
  it("gives every style between 1 and 6 topic hints", () => {
    for (const id of STYLE_IDS) {
      const hints = STYLE_CATALOG[id]?.bestFor ?? [];
      expect(hints.length, `${id} hints`).toBeGreaterThan(0);
      expect(hints.length, `${id} hints`).toBeLessThanOrEqual(6);
    }
  });

  // E5: a style the browser cannot honestly do must say so, in both languages, or the picker
  // would quietly promise a child something it is not showing them.
  it("gives every approximated or partial style a note in every language", () => {
    const needing = stylesNeedingANote();
    expect(needing.length).toBeGreaterThan(0);
    for (const style of needing) {
      for (const lang of LANG_CODES) {
        expect(style.note?.[lang], `${style.id} has no ${lang} note`).toBeTruthy();
      }
    }
  });

  it("marks exactly the styles a browser cannot honestly deliver", () => {
    const byHonesty = (value: string) =>
      STYLE_IDS.filter((id) => STYLE_CATALOG[id]?.honesty === value);
    expect(byHonesty("approximated").sort()).toEqual([
      "ar_vr",
      "mixed_media",
      "photorealistic_cinematic",
      "stop_motion",
    ]);
    expect(byHonesty("partial").sort()).toEqual([
      "exploded_3d",
      "interactive_3d_model",
      "interactive_simulation",
    ]);
  });

  it("sends every 3D style down the html_three path in Phase 1", () => {
    const threeStyles = STYLE_IDS.filter((id) => STYLE_CATALOG[id]?.renderer === "three");
    for (const id of threeStyles) {
      expect(STYLE_CATALOG[id]?.phase1, `${id} phase1`).toBe("html_three");
      expect(STYLE_CATALOG[id]?.zoom, `${id} zoom`).toBe("camera");
    }
  });
});

describe("StyleChoiceSchema", () => {
  it("accepts auto and every real id, and rejects anything else", () => {
    expect(StyleChoiceSchema.parse("auto")).toBe("auto");
    expect(StyleChoiceSchema.parse("flat_vector")).toBe("flat_vector");
    expect(StyleChoiceSchema.safeParse("not_a_style").success).toBe(false);
    expect(StyleChoiceSchema.safeParse("").success).toBe(false);
  });
});

describe("styleHintsForPlanner", () => {
  // The whole point of the three-field summary is that it stays cheap enough to cache.
  it("lists all 35 styles and stays small", () => {
    const hints = styleHintsForPlanner();
    expect(hints.split("\n")).toHaveLength(35);
    for (const id of STYLE_IDS) expect(hints).toContain(id);
    expect(hints.length).toBeLessThan(4000);
  });
});
