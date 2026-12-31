import { describe, expect, it } from "vitest";
import {
  drainEvents as drain,
  emitEvents as emit,
  planEvent as plan,
  planStartedEvent as planStarted,
  planStepEvent as planStep,
  visualEvent as visual,
} from "../test/lessonEvents";
import { logger, recorder } from "./timing.testkit";

/**
 * The measurement redefinition that had to ship with the streaming planner, or the
 * acceptance instrument would lie.
 *
 * `plan` now arrives AFTER every `plan_step` and after some pictures, so a figure measured
 * from `plan` gets worse on paper exactly as the student starts seeing content sooner.
 */

/** Step 0's text, its picture, step 1's text, the completed plan, step 1's picture. */
const streamedLesson = () =>
  emit(planStarted, planStep(0), visual(0), planStep(1), plan, visual(1), { type: "done" });

describe("startLessonTiming with a streaming planner", () => {
  it("times the first step separately from the completed plan", async () => {
    const log = logger();
    await drain(recorder(log).observe(streamedLesson()));

    expect(log.lines[0]?.context).toMatchObject({
      msToPlanStarted: 10,
      msToFirstStep: 20,
      // The fifth event: the plan is complete only once every line has closed.
      msToPlan: 50,
    });
  });

  it("measures each picture from its own step's text, not from the plan", async () => {
    const log = logger();
    await drain(recorder(log).observe(streamedLesson()));

    // step 0: text at 20, picture at 30. step 1: text at 40, picture at 60.
    expect(log.lines[0]?.context.steps).toEqual([
      { stepIndex: 0, msSinceStepText: 10, repaired: false, failed: false },
      { stepIndex: 1, msSinceStepText: 20, repaired: false, failed: false },
    ]);
  });

  it("reports the planner's skipped lines and step-0 divergence", async () => {
    const log = logger();
    const rec = recorder(log);
    rec.onPlannerLines({ skipped: 2, divergence: 1 });
    await drain(rec.observe(emit(planStarted, planStep(0), plan, { type: "done" })));

    expect(log.lines[0]?.context).toMatchObject({ plannerLinesSkipped: 2, step0Divergence: 1 });
  });
});
