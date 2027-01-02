import { describe, expect, it, vi } from "vitest";
import { auditVisual, type AuditInput } from "@/visual-runtime/audit";
import { harness, renderCommand, VISUAL_ID } from "./client.testkit";

/**
 * What the frame reports after it draws, and what it reports when drawing fails.
 *
 * `auditVisual` is imported on purpose: the question is not "did the client set the field" but
 * "does the rule fire when it should and stay quiet when it should not", and only the parent's own
 * rule function answers that.
 */

const TINY = [{ text: "शर्करा", fontSizeUnits: 2.5, widthPx: 40, tofuWidthPx: null }];

function asInput(report: Record<string, unknown>): AuditInput {
  return {
    texts: report.texts as AuditInput["texts"],
    scale: report.scale as number,
    level: "primary",
    lang: "hi",
    renderedNodes: report.renderedNodes as number,
    langAttribute: report.langAttribute as string | null,
    // The parent's decision, and `PersistentBoard` is where it is stated: engine labels are always
    // SVG text, which §3.7 calls impossible-to-miss by construction, so R9 cannot describe a scene.
    plannedLabels: 0,
  };
}

describe("the audit report", () => {
  it("reports scale 0 with no texts in jsdom, and the rules then find nothing", async () => {
    // Criterion 10's jsdom half. jsdom has no layout, so `getScreenCTM` is unavailable and the
    // shipped script returns scale 0 — at which point reporting real font sizes would fire R4 on
    // every label. The real element count still travels, so R11 keeps working without layout.
    const frame = harness({
      audit: { scale: 0, renderedNodes: 3, langAttribute: "hi-IN", texts: TINY },
    });
    await frame.open();
    await frame.send(renderCommand());

    const report = frame.received.find((m) => m.type === "audit")?.report as Record<
      string,
      unknown
    >;
    expect(report.scale).toBe(0);
    expect(report.texts).toEqual([]);
    expect(report.renderedNodes).toBeGreaterThan(0);
    expect(report.visualId).toBe(VISUAL_ID);
    expect(auditVisual(asInput(report))).toEqual([]);
  });

  it("does not mutate the picture it measured", async () => {
    // The clamp is called with a floor of 0, which `runtimeAudit.ts` treats as inert. If this
    // fails, a second enforcer is rewriting text slice 2 already drew at the floor.
    const frame = harness({
      audit: { scale: 8, renderedNodes: 3, langAttribute: "hi-IN", texts: TINY },
    });
    await frame.open();
    await frame.send(renderCommand());
    const before = [...frame.doc.querySelectorAll("text")].map((t) => t.getAttribute("font-size"));
    await frame.send(renderCommand());
    const after = [...frame.doc.querySelectorAll("text")].map((t) => t.getAttribute("font-size"));
    expect(after).toEqual(before);
  });

  it("says nothing when the reporter script is absent, rather than crashing the board", async () => {
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand());
    expect(frame.received.some((m) => m.type === "audit")).toBe(false);
    expect(frame.received.at(-1)).toMatchObject({ type: "rendered" });
  });
});

describe("a render that throws", () => {
  it("fails that slot only, and the next render still works", async () => {
    const frame = harness();
    await frame.open();
    const appendChild = vi.spyOn(frame.doc.body, "appendChild").mockImplementationOnce(() => {
      throw new TypeError("boom");
    });

    await frame.send(renderCommand());
    expect(frame.received.at(-1)).toMatchObject({ type: "render_error", visualId: VISUAL_ID });

    appendChild.mockRestore();
    await frame.send(renderCommand());
    expect(frame.received.at(-1)).toMatchObject({ type: "rendered" });
  });
});
