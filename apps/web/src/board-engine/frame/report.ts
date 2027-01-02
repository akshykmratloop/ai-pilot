/**
 * Corrections applied to the in-frame audit report before it leaves the frame.
 *
 * `RUNTIME_AUDIT_SCRIPT` does the measuring and this does not repeat any of it — every threshold
 * stays in the parent's `audit.ts`, which is the split that keeps one copy of each rule. What this
 * owns is three fields the shipped script cannot get right for a persistent SCENE frame, each with
 * a failure it prevents:
 *
 * 1. `renderedNodes` counts `document.body.querySelectorAll("*")`, and the engine always emits a
 *    root `<svg>` with two `<g>` layers — even for an empty scene. So a blank board reports 3, the
 *    parent's `renderedNodes > 0` check returns no violation, and R11, the runtime blank-board
 *    detector K3 exists for, can never fire. Counted inside the layers instead.
 * 2. `texts` is collected regardless of whether the scale could be measured, and the parent
 *    computes `px = fontSizeUnits * scale`. At `scale: 0` — no layout, or a hidden frame, where
 *    `getScreenCTM()` returns null — every label computes to 0 px and fires R4. An unmeasurable
 *    picture must report NO measurement, not a measurement of zero.
 * 3. `visualId` does not exist on the report at all, because one HTML frame drew one picture. A
 *    persistent frame posts a report per picture, and one arriving after a step change would be
 *    judged against the next picture's language and level.
 */

export interface RawAuditReport {
  scale: number;
  renderedNodes: number;
  langAttribute: string | null;
  texts: unknown[];
}

export interface CorrectedAuditReport extends RawAuditReport {
  visualId: string;
}

/**
 * Elements the engine actually drew: the children of the two layers, not of the document.
 *
 * `svg > g > *` rather than `svg *`, so the layers themselves and the root are excluded — they are
 * scaffolding the renderer emits whether or not a scene had any content.
 */
export function drawnElementCount(doc: Document): number {
  return doc.querySelectorAll("svg > g > *").length;
}

/**
 * Returns the report the parent should see.
 *
 * Pure, and takes the document, so it is testable in jsdom without a bridge — which is where the
 * `scale: 0` case is proved, since jsdom never has layout.
 */
export function correctReport(
  report: RawAuditReport,
  doc: Document,
  visualId: string,
): CorrectedAuditReport {
  const measurable = Number.isFinite(report.scale) && report.scale > 0;
  return {
    scale: measurable ? report.scale : 0,
    renderedNodes: drawnElementCount(doc),
    langAttribute: report.langAttribute,
    texts: measurable ? report.texts : [],
    visualId,
  };
}
