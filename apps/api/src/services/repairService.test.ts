import { ANSWER_VISUAL_INDEX, type RepairVisualRequest } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { GOOD_SVG, collect, makeDeps, noAbort } from "../test/fixtures";
import { createLessonEvents } from "./lessonService";
import { repairVisualEvents } from "./repairService";

const VISUAL_ID = "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21";

/** The client always names the picture it wants redrawn; `origin` says what kind it is. */
const repairOf = (
  errorMessage: string,
  origin: RepairVisualRequest["origin"] = "plan",
): RepairVisualRequest => ({ errorMessage, visualId: VISUAL_ID, origin });

async function startLesson(deps: ReturnType<typeof makeDeps>): Promise<string> {
  const events = await collect(
    createLessonEvents(
      deps,
      { topic: "Photosynthesis", level: "primary", lang: "en", style: "auto" },
      noAbort(),
    ),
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
      repairVisualEvents(deps, id, 0, repairOf("TypeError: x is null"), noAbort()),
    );

    expect(events.map((e) => e.type)).toEqual(["board_item", "done"]);
    expect(events[0]).toMatchObject({
      item: { stepIndex: 0, origin: "plan", body: { format: "html", html: GOOD_SVG } },
    });
  });

  /**
   * The id is the point of the whole task: a repair is the SAME picture redrawn, so the client
   * can replace it in place. A freshly minted id would read as a second picture.
   */
  it("redraws under the id it was given rather than minting a new one", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    const events = await collect(repairVisualEvents(deps, id, 0, repairOf("Error"), noAbort()));

    expect(events[0]).toMatchObject({ item: { visualId: VISUAL_ID } });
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
      repairVisualEvents(deps, id, 0, repairOf("ReferenceError: x is not defined"), noAbort()),
    );
  });

  it("fails for an answer visual with no history", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    const events = await collect(
      repairVisualEvents(deps, id, ANSWER_VISUAL_INDEX, repairOf("Error", "talk"), noAbort()),
    );

    expect(events).toEqual([
      {
        type: "board_item_failed",
        visualId: VISUAL_ID,
        stepIndex: ANSWER_VISUAL_INDEX,
        origin: "talk",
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
      caption: "Blue light scatters most",
      visualBrief: "A beam splitting into colours",
    });

    const events = await collect(
      repairVisualEvents(deps, id, ANSWER_VISUAL_INDEX, repairOf("Error", "talk"), noAbort()),
    );

    expect(events.map((e) => e.type)).toEqual(["board_item", "done"]);
    expect(events[0]).toMatchObject({ item: { origin: "talk", visualId: VISUAL_ID } });
  });

  /**
   * The bug this design exists to prevent. Once an answer's picture no longer lives at a
   * reserved index, a talk-origin repair arriving with a real step's index would have redrawn
   * `plan.steps[index]` — replacing a step the student can still navigate back to with the
   * answer's content. The server must branch on `origin`, never on the index.
   */
  it("redraws the answer, not the step it was addressed to, when the origin is talk", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Let me draw it.",
        caption: "A quick sketch",
        newVisual: { brief: "A blue sky diagram", kind: "svg" },
      }),
    });
    const id = await startLesson(deps);
    deps.store.recordExchange(id, {
      question: "Why is the sky blue?",
      answer: "Scatter of light",
      caption: "Blue light scatters most",
      visualBrief: "A beam splitting into colours",
    });

    const events = await collect(
      repairVisualEvents(deps, id, 1, repairOf("Error", "talk"), noAbort()),
    );

    // Step 1 exists and would have been redrawn had the index decided; origin wins.
    expect(events[0]).toMatchObject({ item: { origin: "talk", stepIndex: 1 } });
    const { plan } = deps.store.get(id);
    expect(plan.steps[1]?.narration).not.toBe("Scatter of light");
  });

  it("fails gracefully when visual generation fails", async () => {
    const deps = makeDeps({}, () => {
      throw new Error("Generation failed");
    });
    const id = await startLesson(deps);
    const events = await collect(repairVisualEvents(deps, id, 0, repairOf("Error"), noAbort()));

    expect(events).toEqual([
      {
        type: "board_item_failed",
        visualId: VISUAL_ID,
        stepIndex: 0,
        origin: "plan",
        reason: "Could not redraw this picture",
      },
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
    await collect(repairVisualEvents(deps, id, 0, repairOf(longError), noAbort()));
  });

  it("reports lesson_not_found for an unknown lesson", async () => {
    const deps = makeDeps();
    const events = await collect(
      repairVisualEvents(
        deps,
        "6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b99",
        0,
        repairOf("Error"),
        noAbort(),
      ),
    );
    expect(events).toMatchObject([{ type: "error", code: "lesson_not_found" }]);
  });
});
