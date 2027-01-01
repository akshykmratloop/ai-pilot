import { ANSWER_VISUAL_INDEX, type BoardItem } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { startLessonTiming } from "../telemetry/timing";
import { collect, makeDeps, noAbort } from "../test/fixtures";
import { withLegacy } from "./legacyEvents";
import { createLessonEvents } from "./lessonService";

const itemAt = (stepIndex: number, origin: BoardItem["origin"]): BoardItem => ({
  visualId: "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21",
  stepIndex,
  origin,
  lang: "en",
  style: "flat_vector",
  body: { format: "html", kind: "svg", html: "<svg></svg>" },
});

describe("withLegacy", () => {
  it("emits only the new event when the flag is off", () => {
    const out = withLegacy({ type: "board_item", item: itemAt(2, "plan") }, false);
    expect(out.map((e) => e.type)).toEqual(["board_item"]);
  });

  it("emits the new event first, then its legacy twin, when the flag is on", () => {
    const out = withLegacy({ type: "board_item", item: itemAt(2, "plan") }, true);
    expect(out.map((e) => e.type)).toEqual(["board_item", "step_visual"]);
    expect(out[1]).toMatchObject({ visual: { stepIndex: 2, kind: "svg" } });
  });

  /**
   * The reason this mapping is not a pass-through.
   *
   * Every pre-1.3b consumer routed an answer's picture by `stepIndex === ANSWER_VISUAL_INDEX`.
   * Once 1.9 moves a talk item's `stepIndex` to the step it sits after, passing that index
   * through would make an old client draw the answer onto a real step — so the compatibility
   * event must put the sentinel back. A compatibility event the compatible client misreads is
   * worse than no event at all.
   */
  it("puts a talk item's legacy twin back on the reserved index", () => {
    const out = withLegacy({ type: "board_item", item: itemAt(3, "talk") }, true);
    expect(out[1]).toMatchObject({ visual: { stepIndex: ANSWER_VISUAL_INDEX } });
  });

  it("maps a talk failure back to the reserved index too", () => {
    const failure = {
      type: "board_item_failed" as const,
      visualId: itemAt(3, "talk").visualId,
      stepIndex: 3,
      origin: "talk" as const,
      reason: "Could not draw this picture",
    };
    const out = withLegacy(failure, true);
    expect(out.map((e) => e.type)).toEqual(["board_item_failed", "step_visual_failed"]);
    expect(out[1]).toMatchObject({ stepIndex: ANSWER_VISUAL_INDEX });
  });

  it("leaves a plan failure's index alone", () => {
    const failure = {
      type: "board_item_failed" as const,
      visualId: itemAt(1, "plan").visualId,
      stepIndex: 1,
      origin: "plan" as const,
      reason: "Could not draw this step",
    };
    expect(withLegacy(failure, true)[1]).toMatchObject({ stepIndex: 1 });
  });

  it("passes any other event through untouched, with or without the flag", () => {
    const done = { type: "done" as const };
    expect(withLegacy(done, true)).toEqual([done]);
    expect(withLegacy(done, false)).toEqual([done]);
  });
});

describe("EVENTS_LEGACY end to end", () => {
  const request = {
    topic: "Photosynthesis",
    level: "primary" as const,
    lang: "en" as const,
    style: "auto" as const,
  };

  it("serves only board_item events by default", async () => {
    const events = await collect(createLessonEvents(makeDeps(), request, noAbort()));
    expect(events.some((e) => e.type === "board_item")).toBe(true);
    expect(events.some((e) => e.type === "step_visual")).toBe(false);
  });

  it("serves both names, paired one for one, when the flag is on", async () => {
    const deps = { ...makeDeps(), eventsLegacy: true };
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    const fresh = events.filter((e) => e.type === "board_item").length;
    const legacy = events.filter((e) => e.type === "step_visual").length;
    expect(fresh).toBeGreaterThan(0);
    expect(legacy).toBe(fresh);
  });

  /**
   * The flag must be invisible to measurement. `timing.ts` records `board_item*` only, so a
   * lesson served with both names must produce exactly the same rows as one served with one —
   * otherwise a compatibility flag silently doubles every step row and reseats the headline
   * first-picture figure on the copy.
   */
  it("does not double-count a step when both names are on the wire", async () => {
    const deps = { ...makeDeps(), eventsLegacy: true };
    const recorder = startLessonTiming(deps.log, { visualConcurrency: deps.visualConcurrency });
    await collect(recorder.observe(createLessonEvents(deps, request, noAbort())));

    const stepIndexes = recorder.snapshot().steps.map((step) => step.stepIndex);
    expect(stepIndexes.length).toBeGreaterThan(0);
    expect(new Set(stepIndexes).size).toBe(stepIndexes.length);
  });
});
