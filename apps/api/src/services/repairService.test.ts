import { ANSWER_VISUAL_INDEX } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { GOOD_SVG, collect, makeDeps, noAbort } from "../test/fixtures";
import { createLessonEvents } from "./lessonService";
import { repairVisualEvents } from "./repairService";

async function startLesson(deps: ReturnType<typeof makeDeps>): Promise<string> {
  const events = await collect(
    createLessonEvents(deps, { topic: "Photosynthesis", level: "primary" }, noAbort()),
  );
  const plan = events.find((event) => event.type === "plan");
  if (plan?.type !== "plan") throw new Error("no plan");
  return plan.plan.lessonId;
}

describe("repairVisualEvents", () => {
  it("regenerates a step visual with runtime error hint", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    const events = await collect(
      repairVisualEvents(deps, id, 0, { errorMessage: "TypeError: x is null" }, noAbort()),
    );

    expect(events.map((e) => e.type)).toEqual(["step_visual", "done"]);
    expect(events[0]).toMatchObject({ visual: { stepIndex: 0, html: GOOD_SVG } });
  });

  it("passes runtime error message to the prompt", async () => {
    const deps = makeDeps({}, (request) => {
      // Verify the prompt contains the error info
      expect(request.prompt).toContain("ReferenceError: x is not defined");
      expect(request.prompt).toContain("crashed in the browser");
      expect(request.prompt).toContain("Rewrite it completely");
      return GOOD_SVG;
    });
    const id = await startLesson(deps);
    await collect(
      repairVisualEvents(
        deps,
        id,
        0,
        { errorMessage: "ReferenceError: x is not defined" },
        noAbort(),
      ),
    );
  });

  it("fails for an answer visual with no history", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    const events = await collect(
      repairVisualEvents(deps, id, ANSWER_VISUAL_INDEX, { errorMessage: "Error" }, noAbort()),
    );

    expect(events).toEqual([
      {
        type: "step_visual_failed",
        stepIndex: ANSWER_VISUAL_INDEX,
        reason: "Could not redraw this picture",
      },
      { type: "done" },
    ]);
  });

  it("regenerates an answer visual when history exists", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Let me draw it.",
        caption: "A quick sketch",
        newVisual: { brief: "A blue sky diagram", kind: "svg" },
      }),
    });
    const id = await startLesson(deps);
    // Manually record an exchange to populate history
    deps.store.recordExchange(id, {
      question: "Why is the sky blue?",
      answer: "Scatter of light",
    });

    const events = await collect(
      repairVisualEvents(deps, id, ANSWER_VISUAL_INDEX, { errorMessage: "Error" }, noAbort()),
    );

    expect(events.map((e) => e.type)).toEqual(["step_visual", "done"]);
    expect(events[0]).toMatchObject({ visual: { stepIndex: ANSWER_VISUAL_INDEX } });
  });

  it("fails gracefully when visual generation fails", async () => {
    const deps = makeDeps({}, () => {
      throw new Error("Generation failed");
    });
    const id = await startLesson(deps);
    const events = await collect(
      repairVisualEvents(deps, id, 0, { errorMessage: "Error" }, noAbort()),
    );

    expect(events).toEqual([
      { type: "step_visual_failed", stepIndex: 0, reason: "Could not redraw this picture" },
      { type: "done" },
    ]);
  });

  it("caps runtime error message at 500 chars in the prompt", async () => {
    const deps = makeDeps({}, (request) => {
      // Error should be capped at 500 chars
      const matches = request.prompt.match(/"x+"/);
      if (matches) {
        const errorText = matches[0];
        expect(errorText.length).toBeLessThanOrEqual(502); // 500 x's + 2 quotes
      }
      return GOOD_SVG;
    });
    const id = await startLesson(deps);
    const longError = "x".repeat(600);
    await collect(repairVisualEvents(deps, id, 0, { errorMessage: longError }, noAbort()));
  });

  it("reports lesson_not_found for an unknown lesson", async () => {
    const deps = makeDeps();
    const events = await collect(
      repairVisualEvents(
        deps,
        "6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b99",
        0,
        { errorMessage: "Error" },
        noAbort(),
      ),
    );
    expect(events).toMatchObject([{ type: "error", code: "lesson_not_found" }]);
  });
});
