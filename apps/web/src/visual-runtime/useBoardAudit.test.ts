import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuditReport } from "./messages";
import { useBoardAudit } from "./useBoardAudit";

const REPORT: AuditReport = {
  scale: 0.489,
  renderedNodes: 12,
  langAttribute: "en",
  texts: [{ text: "Sun", fontSizeUnits: 40, widthPx: 30, tofuWidthPx: 24 }],
};

/** A label at 10 units renders at 4.9px — well under every floor. */
const TINY: AuditReport = {
  ...REPORT,
  texts: [{ text: "Sun", fontSizeUnits: 10, widthPx: 8, tofuWidthPx: 6 }],
};

afterEach(() => vi.restoreAllMocks());

describe("useBoardAudit", () => {
  it("evaluates a report against the level and language the parent knows", () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { result } = renderHook(() =>
      useBoardAudit({ level: "primary", lang: "en", plannedLabels: 1 }),
    );

    act(() => result.current.onAudit(TINY));

    expect(result.current.violations).toEqual([
      { ruleId: "R4", element: "Sun", detail: "4.9px rendered, floor 14px" },
    ]);
  });

  it("says nothing about a picture that passes", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { result } = renderHook(() =>
      useBoardAudit({ level: "primary", lang: "en", plannedLabels: 1 }),
    );

    act(() => result.current.onAudit(REPORT));

    expect(result.current.violations).toEqual([]);
    expect(info).not.toHaveBeenCalled();
  });

  /** One line per picture, not per violation: this is a quality signal, not an error stream. */
  it("logs once per picture, however many rules fired", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { result } = renderHook(() =>
      useBoardAudit({ level: "primary", lang: "en", plannedLabels: 1 }),
    );

    act(() =>
      result.current.onAudit({
        ...TINY,
        texts: [
          { text: "A", fontSizeUnits: 10, widthPx: 8, tofuWidthPx: 6 },
          { text: "B", fontSizeUnits: 10, widthPx: 8, tofuWidthPx: 6 },
        ],
      }),
    );

    expect(result.current.violations).toHaveLength(2);
    expect(info).toHaveBeenCalledTimes(1);
  });

  /** The number 1.11 and the Phase-1a exit need: how often, and which rule. */
  it("counts every rule across every picture it sees", () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const { result } = renderHook(() =>
      useBoardAudit({ level: "primary", lang: "en", plannedLabels: 2 }),
    );

    act(() => result.current.onAudit(TINY));
    act(() => result.current.onAudit(TINY));
    act(() => result.current.onAudit({ ...REPORT, renderedNodes: 0, texts: [] }));

    // The blank board fires R9 as well as R11, and should: the plan asked for two labels and
    // the frame rendered no text at all. Two findings about one picture, both true.
    expect(result.current.counts).toEqual({ R4: 2, R11: 1, R9: 1 });
  });

  /**
   * The picture's own language, which after a mid-class switch is not the lesson's — and the
   * floor differs by 2px between them, so reading the wrong one mis-grades every Hindi label.
   */
  it("grades a Hindi picture against the Hindi floor", () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const hindi = renderHook(() =>
      useBoardAudit({ level: "primary", lang: "hi", plannedLabels: 1 }),
    );
    // 31 units at 0.489 is 15.16px: over the English floor of 14, under Hindi's 16.
    const borderline: AuditReport = {
      ...REPORT,
      langAttribute: "hi-IN",
      texts: [{ text: "सूरज", fontSizeUnits: 31, widthPx: 30, tofuWidthPx: 24 }],
    };

    act(() => hindi.result.current.onAudit(borderline));
    expect(hindi.result.current.violations).toHaveLength(1);

    const english = renderHook(() =>
      useBoardAudit({ level: "primary", lang: "en", plannedLabels: 1 }),
    );
    act(() => english.result.current.onAudit(borderline));
    expect(english.result.current.violations).toEqual([]);
  });
});
