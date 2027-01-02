import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AuditReport } from "./messages";
import { useSceneAudit } from "./useSceneAudit";

/**
 * Criterion 9, asserted through the consumer rather than around it.
 *
 * Two earlier revisions of this slice's plan proved the COUNTER — that an empty scene yields
 * `renderedNodes: 0` — while nothing in production consumed the report at all, so R11 would have
 * been "working" and dead at the same time. These cases go through the hook the frame's reports
 * actually reach, and read the counts it keeps.
 */

const VISUAL_ID = "11111111-2222-4333-8444-555555555555";
const OTHER_ID = "22222222-3333-4444-8555-666666666666";

function report(overrides: Partial<AuditReport> = {}): AuditReport {
  return {
    scale: 8,
    renderedNodes: 9,
    langAttribute: "en",
    texts: [],
    visualId: VISUAL_ID,
    ...overrides,
  };
}

function mount(visualId: string | null = VISUAL_ID) {
  return renderHook(
    ({ id }: { id: string | null }) =>
      useSceneAudit({ level: "primary", lang: "en", visualId: id }),
    { initialProps: { id: visualId } },
  );
}

describe("R11 on the scene path", () => {
  it("fires when the frame reports nothing drawn", () => {
    const { result } = mount();
    result.current.onAudit(report({ renderedNodes: 0 }));
    expect(result.current.counts.R11).toBe(1);
  });

  it("stays quiet when the frame drew something", () => {
    const { result } = mount();
    result.current.onAudit(report({ renderedNodes: 9 }));
    expect(result.current.counts.R11).toBeUndefined();
  });

  it("never fires R9, because the engine's labels are always SVG text", () => {
    // `plannedLabels: 0` is set here, in the parent, and this is what it buys: a frame with no
    // measurable text — every layout-less frame, and every hidden one — must not look like a
    // picture whose labels went missing.
    const { result } = mount();
    result.current.onAudit(report({ scale: 0, texts: [], renderedNodes: 9 }));
    expect(result.current.counts.R9).toBeUndefined();
    expect(result.current.violations).toEqual([]);
  });
});

describe("a report for a picture that is no longer showing", () => {
  it("is dropped rather than judged against its successor", () => {
    const { result } = mount(OTHER_ID);
    result.current.onAudit(report({ renderedNodes: 0, visualId: VISUAL_ID }));
    expect(result.current.counts.R11).toBeUndefined();
  });

  it("is still accepted when it carries no id at all, as the HTML frame's reports do", () => {
    const { result } = mount(OTHER_ID);
    result.current.onAudit({ scale: 8, renderedNodes: 0, langAttribute: "en", texts: [] });
    expect(result.current.counts.R11).toBe(1);
  });
});

describe("the callback the bridge holds", () => {
  it("keeps one identity across renders, because the bridge outlives them", () => {
    // The bridge is created once per class and keeps the options object it was handed. A callback
    // whose identity changed with `lang` would be captured stale at boot and every later report
    // would be judged with the language the class started in.
    const view = mount();
    const first = view.result.current.onAudit;
    view.rerender({ id: OTHER_ID });
    expect(view.result.current.onAudit).toBe(first);
  });

  it("still sees the CURRENT picture through that stable identity", () => {
    const view = mount(VISUAL_ID);
    const captured = view.result.current.onAudit;
    view.rerender({ id: OTHER_ID });

    // Captured before the change, called after it: the old picture's report is now stale.
    captured(report({ renderedNodes: 0, visualId: VISUAL_ID }));
    expect(view.result.current.counts.R11).toBeUndefined();

    captured(report({ renderedNodes: 0, visualId: OTHER_ID }));
    expect(view.result.current.counts.R11).toBe(1);
  });
});
