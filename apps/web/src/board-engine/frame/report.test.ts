import { describe, expect, it } from "vitest";
import { auditVisual, type AuditInput } from "@/visual-runtime/audit";
import { parseScene } from "../parser";
import { render } from "../render";
import { correctReport, drawnElementCount, type RawAuditReport } from "./report";

/**
 * The three corrections, each tested against the failure it prevents rather than against itself.
 *
 * The parent's `auditVisual` is imported here deliberately: the question is not "did we set the
 * field" but "does the rule now fire when it should and stay quiet when it should not", and only
 * the real rule function answers that. The frame never imports this in production — see
 * `constants.pin.test.ts` for why the boundary is drawn where it is.
 */

const VISUAL_ID = "11111111-2222-4333-8444-555555555555";
const PRESETS = new Set(["flat_vector", "anim_2d"]);
const LANGS = new Set(["en", "hi"]);

const PLANTS_SCENE = `S flat_vector hi
ico sun 22 18 sun 14
ico leaf 80 58 leaf 40
@s1
arr l1 sun leaf "सूरज की रोशनी" y
@s2
circ co2 22 70 6 "CO₂" d
arr l2 co2 leaf d
circ h2o 80 92 6 "पानी" b
arr l3 h2o leaf b
@s3
box sugar 128 40 26 12 "शर्करा" g
arr l4 leaf sugar g`;

function draw(text: string, preset = "flat_vector", lang = "en"): Document {
  const doc = document.implementation.createHTMLDocument("board");
  const parsed = parseScene(
    { text, preset, lang },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  doc.body.appendChild(render(doc, parsed.doc, { preset }).root);
  return doc;
}

function raw(overrides: Partial<RawAuditReport> = {}): RawAuditReport {
  return { scale: 8, renderedNodes: 3, langAttribute: "en", texts: [], ...overrides };
}

function asInput(report: ReturnType<typeof correctReport>): AuditInput {
  return {
    texts: report.texts as AuditInput["texts"],
    scale: report.scale,
    level: "primary",
    lang: "en",
    renderedNodes: report.renderedNodes,
    langAttribute: report.langAttribute,
    // The parent's decision, stated in `PersistentBoard`: engine labels are always SVG text, which
    // §3.7 calls impossible-to-miss by construction, so R9 has nothing to describe on this path.
    plannedLabels: 0,
  };
}

describe("renderedNodes counts what the engine drew", () => {
  it("is 0 for an empty scene, where the shipped counter would say 3", () => {
    const doc = draw("S flat_vector en");
    // What `runtimeAudit.ts` would have reported: the root and its two layers.
    expect(doc.body.querySelectorAll("*").length).toBeGreaterThanOrEqual(3);
    expect(drawnElementCount(doc)).toBe(0);
  });

  it("makes R11 fire on a blank board — the detector K3 exists for", () => {
    const doc = draw("S flat_vector en");
    const violations = auditVisual(asInput(correctReport(raw(), doc, VISUAL_ID)));
    expect(violations.map((v) => v.ruleId)).toEqual(["R11"]);
  });

  it("counts §3.1's plants scene and keeps R11 quiet", () => {
    const doc = draw(PLANTS_SCENE, "flat_vector", "hi");
    expect(drawnElementCount(doc)).toBeGreaterThan(0);
    const violations = auditVisual(asInput(correctReport(raw(), doc, VISUAL_ID)));
    expect(violations.map((v) => v.ruleId)).not.toContain("R11");
  });
});

describe("an unmeasurable scale reports no measurement", () => {
  const TINY = [{ text: "सूरज", fontSizeUnits: 2.5, widthPx: 40, tofuWidthPx: null }];

  it("drops texts at scale 0, which is what jsdom and a hidden frame both produce", () => {
    const doc = draw(PLANTS_SCENE, "flat_vector", "hi");
    const corrected = correctReport(raw({ scale: 0, texts: TINY }), doc, VISUAL_ID);
    expect(corrected.scale).toBe(0);
    expect(corrected.texts).toEqual([]);
  });

  it("would otherwise fire R4 on every single label", () => {
    // The defect this correction exists for: `audit.ts` computes `px = fontSizeUnits * scale`, so
    // real measurements at scale 0 are all 0 px and every one of them is under the floor.
    const doc = draw(PLANTS_SCENE, "flat_vector", "hi");
    const uncorrected = asInput({ ...correctReport(raw(), doc, VISUAL_ID), scale: 0, texts: TINY });
    expect(auditVisual(uncorrected).map((v) => v.ruleId)).toContain("R4");

    const corrected = asInput(correctReport(raw({ scale: 0, texts: TINY }), doc, VISUAL_ID));
    expect(auditVisual(corrected)).toEqual([]);
  });

  it("keeps real measurements when the scale is real", () => {
    const doc = draw(PLANTS_SCENE, "flat_vector", "hi");
    expect(correctReport(raw({ scale: 8, texts: TINY }), doc, VISUAL_ID).texts).toEqual(TINY);
  });

  it("treats a non-finite scale as unmeasurable too", () => {
    const doc = draw(PLANTS_SCENE);
    const corrected = correctReport(raw({ scale: Number.NaN, texts: TINY }), doc, VISUAL_ID);
    expect(corrected.scale).toBe(0);
    expect(corrected.texts).toEqual([]);
  });
});

describe("the report names its picture", () => {
  it("carries the visualId the render was for", () => {
    const doc = draw(PLANTS_SCENE);
    expect(correctReport(raw(), doc, VISUAL_ID).visualId).toBe(VISUAL_ID);
  });
});
