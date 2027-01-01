import { ANSWER_VISUAL_INDEX } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { GOOD_SVG, collect, makeDeps, noAbort } from "../test/fixtures";
import { createLessonEvents } from "./lessonService";
import { answerQuestionEvents } from "./questionService";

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

const ask = (overrides = {}) => ({
  question: "Why are leaves green?",
  currentStepIndex: 1,
  deeper: false,
  ...overrides,
});

describe("answerQuestionEvents", () => {
  it("answers without a visual", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    const events = await collect(answerQuestionEvents(deps, id, ask(), noAbort()));
    expect(events).toEqual([
      {
        type: "answer",
        narration: "Good question!",
        caption: "Nice",
        insertAfterStep: null,
        hasVisual: false,
      },
      { type: "done" },
    ]);
  });

  it("adds a visual after the current step when the tutor asks for one", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Look closer.",
        caption: "Chlorophyll",
        newVisual: { brief: "Zoom into a leaf cell", kind: "svg" },
      }),
    });
    const id = await startLesson(deps);
    const events = await collect(answerQuestionEvents(deps, id, ask(), noAbort()));
    expect(events[0]).toMatchObject({ type: "answer", insertAfterStep: 1, hasVisual: true });
    expect(events[1]).toMatchObject({
      type: "board_item",
      // `origin` is what marks this as an answer's picture now; the reserved index rides along
      // for one release so the legacy twin and the client's repair URL still line up.
      item: { stepIndex: ANSWER_VISUAL_INDEX, origin: "talk", body: { html: GOOD_SVG } },
    });
    expect(events[2]).toEqual({ type: "done" });
  });

  it("clamps insertAfterStep to the last step", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Look.",
        caption: "Zoom",
        newVisual: { brief: "Zoom in", kind: "canvas" },
      }),
    });
    const id = await startLesson(deps);
    const events = await collect(
      answerQuestionEvents(deps, id, ask({ currentStepIndex: 20 }), noAbort()),
    );
    expect(events[0]).toMatchObject({ insertAfterStep: 2 });
  });

  it("escalates 'explain deeper' to the planner tier", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    deps.llm.calls.length = 0;
    await collect(answerQuestionEvents(deps, id, ask({ deeper: true }), noAbort()));
    const answerCall = deps.llm.calls.find(
      (call) => "schemaName" in call && call.schemaName === "teacher_answer",
    );
    expect(answerCall?.tier).toBe("planner");
  });

  it("declines a blocked question in character, with no model text echoed", async () => {
    const deps = makeDeps({
      moderation_verdict: (request) =>
        request.prompt.includes("<question>")
          ? { allowed: false, reason: "SECRET-MODEL-REASON" }
          : { allowed: true, reason: "ok" },
    });
    const id = await startLesson(deps);
    const events = await collect(answerQuestionEvents(deps, id, ask(), noAbort()));
    expect(events[0]).toMatchObject({ type: "answer", hasVisual: false, insertAfterStep: null });
    expect(JSON.stringify(events)).not.toContain("SECRET-MODEL-REASON");
  });

  it("remembers the exchange for follow-up context", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    await collect(answerQuestionEvents(deps, id, ask(), noAbort()));
    expect(deps.store.get(id).history).toEqual([
      {
        question: "Why are leaves green?",
        answer: "Good question!",
        // The caption and the brief are kept too (task 1.12): they are what a repair of this
        // answer's picture used to invent, because the board item carries neither.
        caption: "Nice",
        visualBrief: null,
      },
    ]);
  });

  /** The brief is the one a picture was actually asked for, so a redraw asks for the same thing. */
  it("remembers the brief of the answer's picture when there is one", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Let me draw it.",
        caption: "A quick sketch",
        newVisual: { brief: "A leaf with its chloroplasts", kind: "svg" },
      }),
    });
    const id = await startLesson(deps);
    await collect(answerQuestionEvents(deps, id, ask(), noAbort()));
    expect(deps.store.get(id).history[0]).toMatchObject({
      caption: "A quick sketch",
      visualBrief: "A leaf with its chloroplasts",
    });
  });

  it("reports lesson_not_found for an unknown lesson", async () => {
    const deps = makeDeps();
    const events = await collect(
      answerQuestionEvents(deps, "6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b99", ask(), noAbort()),
    );
    expect(events).toMatchObject([{ type: "error", code: "lesson_not_found" }]);
  });
});
