import type { LessonEvent } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { UpstreamError } from "../providers/llm/errors";
import {
  LESSON_ID,
  drainEvents as drain,
  emitEvents as emit,
  planEvent as plan,
  planStartedEvent as planStarted,
  visualEvent as visual,
  visualFailedEvent,
} from "../test/lessonEvents";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import {
  LessonTimingSchema,
  TIMING_LOG_MESSAGE,
  startLessonTiming,
  type LessonTiming,
  type TimingLogger,
} from "./timing";

function logger(): TimingLogger & { lines: Array<{ context: LessonTiming; message: string }> } {
  const lines: Array<{ context: LessonTiming; message: string }> = [];
  return {
    lines,
    info: (context, message) => void lines.push({ context: context as LessonTiming, message }),
  };
}

/** Advances a fixed amount per reading, so every ms field is assertable. */
function clock(stepMs: number): () => number {
  let now = 0;
  return () => {
    const value = now;
    now += stepMs;
    return value;
  };
}

const recorder = (log: TimingLogger, now = clock(10), visualConcurrency = 8) =>
  startLessonTiming(log, {
    visualConcurrency,
    now,
    wallClock: () => new Date("2026-12-31T12:00:00.000Z"),
  });

describe("startLessonTiming", () => {
  it("passes every event through untouched", async () => {
    const log = logger();
    const events = await drain(
      recorder(log).observe(emit(planStarted, plan, visual(0), { type: "done" })),
    );
    expect(events.map((e) => e.type)).toEqual(["plan_started", "plan", "step_visual", "done"]);
  });

  it("writes exactly one log line, valid against the schema", async () => {
    const log = logger();
    await drain(recorder(log).observe(emit(planStarted, plan, visual(0), { type: "done" })));

    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]?.message).toBe(TIMING_LOG_MESSAGE);
    expect(() => LessonTimingSchema.parse(log.lines[0]?.context)).not.toThrow();
  });

  // The record must survive the path that produced 2 of 9 dead lessons: a blocked topic
  // returns before any plan, so plannedSteps is 0 and 0/0 would be NaN, which Zod rejects.
  it("still writes one valid line when the topic was blocked", async () => {
    const log = logger();
    await drain(
      recorder(log).observe(
        emit(planStarted, { type: "error", code: "topic_not_allowed", message: "no" }),
      ),
    );

    expect(log.lines).toHaveLength(1);
    expect(() => LessonTimingSchema.parse(log.lines[0]?.context)).not.toThrow();
    expect(log.lines[0]?.context).toMatchObject({
      outcome: "error",
      errorCode: "topic_not_allowed",
      plannedSteps: 0,
      fallbackRate: 0,
    });
  });

  it("times each milestone from the moment the recorder was created", async () => {
    const log = logger();
    // t0 is read first, so the events land at 10, 20, 30, 40.
    await drain(recorder(log).observe(emit(planStarted, plan, visual(0), { type: "done" })));
    expect(log.lines[0]?.context).toMatchObject({
      msToPlanStarted: 10,
      msToPlan: 20,
      msToFirstVisual: 30,
      msToDone: 40, // one clock reading per event, so the fourth event is the fourth tick
      lessonId: LESSON_ID,
      level: "primary",
      startedAt: "2026-12-31T12:00:00.000Z",
    });
  });

  it("keeps the first picture's time when later pictures follow", async () => {
    const log = logger();
    await drain(
      recorder(log).observe(emit(planStarted, plan, visual(0), visual(1), { type: "done" })),
    );
    expect(log.lines[0]?.context.msToFirstVisual).toBe(30);
    expect(log.lines[0]?.context.steps).toHaveLength(2);
  });

  it("counts a failed step and reports the fallback rate over planned steps", async () => {
    const log = logger();
    await drain(
      recorder(log).observe(
        emit(planStarted, plan, visual(0), visualFailedEvent(1), { type: "done" }),
      ),
    );
    expect(log.lines[0]?.context).toMatchObject({ failedSteps: 1, plannedSteps: 2 });
    expect(log.lines[0]?.context.fallbackRate).toBeCloseTo(0.5);
  });

  it("records a repair against the step that needed it, not the lesson", async () => {
    const log = logger();
    const rec = recorder(log);
    rec.onRepair(1);
    await drain(rec.observe(emit(planStarted, plan, visual(0), visual(1), { type: "done" })));

    const { steps, repairs } = log.lines[0]?.context ?? { steps: [], repairs: -1 };
    expect(repairs).toBe(1);
    expect(steps.find((s) => s.stepIndex === 1)?.repaired).toBe(true);
    expect(steps.find((s) => s.stepIndex === 0)?.repaired).toBe(false);
  });

  it("counts the model calls the lesson asked for, per tier", async () => {
    const log = logger();
    const rec = recorder(log);
    const llm = rec.instrument(new FakeLlmProvider(() => ({ ok: true })));
    await llm.generateText({ tier: "visual", system: "s", prompt: "p", maxTokens: 10 });
    await drain(rec.observe(emit(planStarted, plan, { type: "done" })));

    expect(log.lines[0]?.context.modelCalls).toEqual({
      planner: 0,
      opener: 0,
      visual: 1,
      tutor: 0,
    });
  });

  it("reports zero calls when nothing instrumented the provider", async () => {
    const log = logger();
    await drain(recorder(log).observe(emit(planStarted, { type: "done" })));
    expect(log.lines[0]?.context.modelCalls).toEqual({
      planner: 0,
      opener: 0,
      visual: 0,
      tutor: 0,
    });
  });

  // A client closing the tab is not a failed lesson, and the two must not look alike.
  it("calls an abandoned lesson aborted", async () => {
    const log = logger();
    const controller = new AbortController();
    controller.abort();
    await drain(recorder(log).observe(emit(planStarted, plan), controller.signal));
    expect(log.lines[0]?.context.outcome).toBe("aborted");
  });

  // A throw never becomes an `error` event, so the recorder has to name it itself. The
  // route cannot: its catch runs after this generator's finally has already logged.
  it("names a throw that never became an error event, and still logs once", async () => {
    const log = logger();
    async function* broken(): AsyncGenerator<LessonEvent> {
      yield planStarted;
      throw new UpstreamError("fake", "upstream died");
    }
    await expect(drain(recorder(log).observe(broken()))).rejects.toThrow("upstream died");

    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]?.context).toMatchObject({
      outcome: "error",
      errorCode: "upstream_error",
    });
  });

  it("maps an unknown throw to internal_error rather than inventing a cause", async () => {
    const log = logger();
    async function* broken(): AsyncGenerator<LessonEvent> {
      yield planStarted;
      throw new Error("something odd");
    }
    await expect(drain(recorder(log).observe(broken()))).rejects.toThrow();
    expect(log.lines[0]?.context.errorCode).toBe("internal_error");
  });

  // So a reader can check the msSincePlan claim instead of taking it on trust.
  it("records the concurrency the lesson actually ran at", async () => {
    const log = logger();
    await drain(recorder(log, clock(10), 2).observe(emit(planStarted, { type: "done" })));
    expect(log.lines[0]?.context.visualConcurrency).toBe(2);
  });

  // backend.md: never log full prompts or PII. The topic is student free text.
  it("never puts the topic in the record", async () => {
    const log = logger();
    await drain(recorder(log).observe(emit(planStarted, plan, { type: "done" })));
    expect(JSON.stringify(log.lines[0]?.context)).not.toContain("Photosynthesis");
  });

  it("snapshot matches the line that was logged", async () => {
    const log = logger();
    const rec = recorder(log);
    await drain(rec.observe(emit(planStarted, plan, visual(0), { type: "done" })));
    expect(rec.snapshot()).toEqual(log.lines[0]?.context);
  });
});
