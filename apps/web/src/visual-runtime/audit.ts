import type { LangCode, Level } from "@aipilot/protocol";

/**
 * Measuring the picture that was actually drawn (§3.7, rules R4, R9, R11, R13).
 *
 * Pure functions over measurements someone else took. The split is the point: jsdom has no
 * layout, so `getCTM()`, `getBBox()` and `measureText()` return zeros there and a test written
 * against the DOM would assert nothing. Here the arithmetic — which is where the rules live — is
 * unit-testable, and the thin DOM-reading half that feeds it runs inside the frame and is what
 * task 1.0b's Playwright exercises for real.
 *
 * This commit MEASURES and reports. Task 1.11 owns acting on a violation (autofit, or the one
 * repair call for model-caused rules); `useBoardAudit` only logs and counts until then, which is
 * stated so the message is not mistaken for a channel nobody reads.
 */

export const AUDIT_RULES = ["R4", "R9", "R11", "R13"] as const;
export type AuditRuleId = (typeof AUDIT_RULES)[number];

/**
 * Cap on what the sandbox may report.
 *
 * This used to say it matched "the parent's 16 KB message drop". No such drop existed: slice 3 of
 * task 1.8a grepped for it and found only this sentence, then implemented the cap
 * (`MAX_BRIDGE_MESSAGE_BYTES`) it had been claiming. The two are independent limits — this one
 * bounds how many violations one report may carry, the other bounds the message's size — and
 * neither derives from the other. A comment is not evidence.
 */
export const MAX_AUDIT_VIOLATIONS = 16;
export const MAX_AUDIT_DETAIL_CHARS = 80;

export interface AuditViolation {
  ruleId: AuditRuleId;
  /** Which element, in whatever way the frame could name it; "" when there is none. */
  element: string;
  detail: string;
}

/** One rendered text node, measured in the frame. */
export interface TextMeasurement {
  /** The label itself, so a report can name it. Truncated by the reporter, not here. */
  text: string;
  /** Font size in the picture's own user units, as authored. */
  fontSizeUnits: number;
  /** Advance width of the string as rendered, in px. */
  widthPx: number;
  /**
   * Advance width of the same string in the missing-glyph fallback, in px.
   *
   * The tofu test (R13): a font with no Devanagari draws every character as the same .notdef
   * box, so the measured width collapses onto the fallback's. Null when the frame could not
   * measure a comparison, which is reported as no violation rather than a guess.
   */
  tofuWidthPx: number | null;
}

export interface AuditInput {
  texts: readonly TextMeasurement[];
  /**
   * User units to CSS px, read from `getCTM()`.
   *
   * From the real matrix rather than from the viewBox, which is why this survives a viewBox
   * change and why commit 6's prompt figure is a convenience while this is the enforcement.
   */
  scale: number;
  level: Level;
  lang: LangCode;
  /** Rendered element count at first paint; 0 is a blank board (K3's runtime detector). */
  renderedNodes: number;
  /** The `lang` attribute found on the document root, or null. */
  langAttribute: string | null;
  /** How many labels the plan asked for, so a missing overlay can be told from "no labels". */
  plannedLabels: number;
}

/** R4's floor in CSS px: 14, 18 for the youngest, +2 where matras need the height. */
export function fontFloorPx(level: Level, lang: LangCode): number {
  const base = level === "early" ? 18 : 14;
  return lang === "en" ? base : base + 2;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** R4: text too small to read, measured through the rendered scale rather than assumed. */
function tooSmall(input: AuditInput): AuditViolation[] {
  const floor = fontFloorPx(input.level, input.lang);
  const violations: AuditViolation[] = [];
  for (const text of input.texts) {
    const px = text.fontSizeUnits * input.scale;
    if (px >= floor) continue;
    violations.push({
      ruleId: "R4",
      element: text.text,
      detail: `${round(px)}px rendered, floor ${floor}px`,
    });
  }
  return violations;
}

/**
 * R9: the plan asked for labels and the frame rendered no text at all.
 *
 * The rule exists because canvas and three draw text into pixels, where R1–R7 cannot see it. A
 * frame with plan labels and zero measurable text is either unlabelled or labelled invisibly to
 * the audit, and both are failures of the same kind.
 */
function labelsMissing(input: AuditInput): AuditViolation[] {
  if (input.plannedLabels === 0 || input.texts.length > 0) return [];
  return [
    {
      ruleId: "R9",
      element: "",
      detail: `${input.plannedLabels} labels planned, none rendered as text`,
    },
  ];
}

/** R11's first-paint half. The loop-duration half waits for 1.11 — see the note in this file. */
function blankBoard(input: AuditInput): AuditViolation[] {
  if (input.renderedNodes > 0) return [];
  return [{ ruleId: "R11", element: "", detail: "nothing rendered at first paint" }];
}

/** R13: Devanagari needs a declared language and a font that actually has the glyphs. */
function devanagariFaults(input: AuditInput): AuditViolation[] {
  if (input.lang === "en") return [];
  const violations: AuditViolation[] = [];
  if (input.langAttribute === null || input.langAttribute.length === 0) {
    violations.push({ ruleId: "R13", element: "", detail: "no lang attribute on the document" });
  }
  for (const text of input.texts) {
    // Equal advance widths mean every glyph came back as the same .notdef box.
    if (text.tofuWidthPx === null || text.widthPx !== text.tofuWidthPx) continue;
    violations.push({
      ruleId: "R13",
      element: text.text,
      detail: "renders as missing-glyph boxes",
    });
  }
  return violations;
}

/**
 * Every rule, in rule order, capped.
 *
 * Capped rather than truncated silently: the cap is part of the protocol the parent validates
 * against, and a picture with 40 tiny labels has the same lesson as one with 16.
 */
export function auditVisual(input: AuditInput): AuditViolation[] {
  return [
    ...blankBoard(input),
    ...tooSmall(input),
    ...labelsMissing(input),
    ...devanagariFaults(input),
  ]
    .slice(0, MAX_AUDIT_VIOLATIONS)
    .map((violation) => ({
      ...violation,
      element: violation.element.slice(0, MAX_AUDIT_DETAIL_CHARS),
      detail: violation.detail.slice(0, MAX_AUDIT_DETAIL_CHARS),
    }));
}

/**
 * The font size a violating label should be clamped to, in user units.
 *
 * Returned rather than applied, so the decision is testable without a DOM. The frame applies it;
 * 1.11 replaces the clamp with a real reflow, because a clamp applied AFTER layout is itself how
 * labels end up overlapping — which is the other half of K4.
 */
export function clampedFontUnits(level: Level, lang: LangCode, scale: number): number | null {
  if (scale <= 0) return null;
  return fontFloorPx(level, lang) / scale;
}
