// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  auditVisual,
  clampedFontUnits,
  fontFloorPx,
  MAX_AUDIT_VIOLATIONS,
  type AuditInput,
  type TextMeasurement,
} from "./audit";

/**
 * The audit's rules, one test per rule (§3.7).
 *
 * These run in jsdom, which has NO layout: `getCTM()` and `measureText()` return zeros there.
 * That is exactly why the rules are pure functions over measurements taken elsewhere — a test
 * written against the real DOM would assert nothing at all and pass. The DOM-reading half is
 * `runtimeAudit.ts`, and 1.0b's Playwright is what exercises it for real.
 */

function text(overrides: Partial<TextMeasurement> = {}): TextMeasurement {
  return { text: "Sun", fontSizeUnits: 40, widthPx: 30, tofuWidthPx: 24, ...overrides };
}

function input(overrides: Partial<AuditInput> = {}): AuditInput {
  return {
    texts: [text()],
    // 0.489 px per unit is the worst supported box commit 6 derives the prompt floor from.
    scale: 0.489,
    level: "primary",
    lang: "en",
    renderedNodes: 12,
    langAttribute: "en",
    plannedLabels: 1,
    ...overrides,
  };
}

describe("the font floor (R4)", () => {
  it.each([
    ["primary", "en", 14],
    ["middle", "en", 14],
    ["senior", "en", 14],
    ["early", "en", 18],
    ["primary", "hi", 16],
    ["early", "hi", 20],
  ] as const)("is %s px for %s/%s", (level, lang, expected) => {
    expect(fontFloorPx(level, lang)).toBe(expected);
  });

  /**
   * Measured through the RENDERED scale, not the authored number. That is the whole point of
   * reading `getCTM()`: a picture can declare `font-size="40"` and still draw 8 px text if the
   * author also wrote a viewBox we did not ask for.
   */
  it("fails a label whose rendered size is under the floor", () => {
    // 20 units at 0.489 px/unit is 9.8 px.
    const found = auditVisual(input({ texts: [text({ fontSizeUnits: 20 })] }));
    expect(found).toEqual([{ ruleId: "R4", element: "Sun", detail: "9.8px rendered, floor 14px" }]);
  });

  it("passes a label exactly at the floor", () => {
    // 14 / 0.489 = 28.63 units, so 29 units renders at 14.18 px.
    expect(auditVisual(input({ texts: [text({ fontSizeUnits: 29 })] }))).toEqual([]);
  });

  it("holds early-level text to the higher floor", () => {
    const at15px = input({ level: "early", texts: [text({ fontSizeUnits: 31 })] });
    expect(auditVisual(at15px)).toHaveLength(1);
    expect(auditVisual({ ...at15px, level: "primary" })).toEqual([]);
  });

  it("reports every small label, not just the first", () => {
    const found = auditVisual(
      input({
        texts: [
          text({ text: "A", fontSizeUnits: 10 }),
          text({ text: "B", fontSizeUnits: 10 }),
          text({ text: "C", fontSizeUnits: 40 }),
        ],
      }),
    );
    expect(found.map((v) => v.element)).toEqual(["A", "B"]);
  });
});

describe("labels the audit cannot see (R9)", () => {
  /**
   * Canvas and three draw text into pixels, where the layout rules cannot reach it. A frame with
   * plan labels and no measurable text is either unlabelled or labelled invisibly to the audit,
   * and both fail the same way.
   */
  it("fails when the plan asked for labels and none were rendered as text", () => {
    const found = auditVisual(input({ texts: [], plannedLabels: 3 }));
    expect(found).toEqual([
      { ruleId: "R9", element: "", detail: "3 labels planned, none rendered as text" },
    ]);
  });

  it("says nothing when the plan asked for no labels", () => {
    expect(auditVisual(input({ texts: [], plannedLabels: 0 }))).toEqual([]);
  });
});

describe("a blank board (R11)", () => {
  /** The runtime detector for K3: ~7% of steps returned a picture that drew nothing. */
  it("fails when nothing rendered at first paint", () => {
    expect(auditVisual(input({ renderedNodes: 0, texts: [], plannedLabels: 0 }))).toEqual([
      { ruleId: "R11", element: "", detail: "nothing rendered at first paint" },
    ]);
  });

  /** Reported first, because every other rule is noise once the board is empty. */
  it("is reported before the label rules", () => {
    const found = auditVisual(input({ renderedNodes: 0, texts: [text({ fontSizeUnits: 5 })] }));
    expect(found[0]?.ruleId).toBe("R11");
  });
});

describe("Devanagari faults (R13)", () => {
  it("fails a Hindi picture with no lang attribute", () => {
    const found = auditVisual(input({ lang: "hi", langAttribute: null }));
    expect(found).toContainEqual({
      ruleId: "R13",
      element: "",
      detail: "no lang attribute on the document",
    });
  });

  it("treats an empty lang attribute as missing", () => {
    expect(auditVisual(input({ lang: "hi", langAttribute: "" }))).toHaveLength(1);
  });

  /**
   * Equal advance widths mean every glyph came back as the same .notdef box — the tofu test. A
   * picture like that looks drawn and reads as nonsense to the one student who can read it.
   */
  it("fails a label that renders as missing-glyph boxes", () => {
    const found = auditVisual(
      input({
        lang: "hi",
        langAttribute: "hi-IN",
        texts: [text({ text: "सूरज", widthPx: 48, tofuWidthPx: 48 })],
      }),
    );
    expect(found).toEqual([
      { ruleId: "R13", element: "सूरज", detail: "renders as missing-glyph boxes" },
    ]);
  });

  /** An unmeasurable comparison is reported as nothing, never as a fault. */
  it("says nothing when the frame could not measure a comparison", () => {
    const found = auditVisual(
      input({ lang: "hi", langAttribute: "hi-IN", texts: [text({ tofuWidthPx: null })] }),
    );
    expect(found).toEqual([]);
  });

  it("does not apply to an English picture", () => {
    const found = auditVisual(
      input({ lang: "en", langAttribute: null, texts: [text({ widthPx: 48, tofuWidthPx: 48 })] }),
    );
    expect(found).toEqual([]);
  });
});

describe("what crosses the wire is bounded", () => {
  it("caps the violations it returns", () => {
    const many = Array.from({ length: 40 }, (_unused, index) =>
      text({ text: `L${index}`, fontSizeUnits: 5 }),
    );
    expect(auditVisual(input({ texts: many }))).toHaveLength(MAX_AUDIT_VIOLATIONS);
  });

  it("truncates a label the model made long", () => {
    const found = auditVisual(
      input({ texts: [text({ text: "x".repeat(300), fontSizeUnits: 5 })] }),
    );
    expect(found[0]?.element).toHaveLength(80);
  });
});

describe("the in-frame clamp", () => {
  /** Returned, not applied, so the decision is testable where there is no DOM to apply it to. */
  it("gives the unit size that renders at the floor", () => {
    expect(clampedFontUnits("primary", "en", 0.5)).toBe(28);
    expect(clampedFontUnits("early", "en", 0.5)).toBe(36);
  });

  it("gives nothing when the frame could not measure a scale", () => {
    expect(clampedFontUnits("primary", "en", 0)).toBeNull();
  });
});
