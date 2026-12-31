import { ErrorCodeSchema, LevelSchema, type ErrorCode, type LessonEvent } from "@aipilot/protocol";
import { z } from "zod";
import type { LlmProvider } from "../providers/llm/base";
import { ModelTierSchema } from "../providers/llm/base";
import { CountingLlmProvider, type ModelCallCounts } from "../providers/llm/counting";
import { errorCodeFor } from "../services/errorMapping";

/** One structured line per lesson. The bench reads the server's stdout for this message. */
export const TIMING_LOG_MESSAGE = "lesson timing";

/** A plan is capped at 8 steps (lesson.ts), so every step bound here is 8, not 20. */
const MAX_STEPS = 8;
const StepIndex = z.number().int().min(0).max(MAX_STEPS);
const Millis = z.number().int().min(0).nullable();

export const StepTimingSchema = z.object({
  stepIndex: StepIndex,
  /**
   * From this step's OWN `plan_step` event to its picture — the wait the student actually
   * feels at that step, and V3's "felt wait 0" is `<= 0` on this number.
   *
   * It replaces `msSincePlan`, which measured from the `plan` event. That definition died
   * with the streaming planner: `plan` is now emitted after every `plan_step` and after
   * some pictures, so "since plan" would be negative for the early steps and would make the
   * headline figure get worse on paper exactly as the student starts seeing content sooner.
   * The rename is deliberate — a field still called `msSincePlan` would have quietly meant
   * something else in every baseline taken after this commit.
   */
  msSinceStepText: z.number().int().min(0),
  repaired: z.boolean(),
  failed: z.boolean(),
});
export type StepTiming = z.infer<typeof StepTimingSchema>;

/**
 * Derived from the tier enum, not written out by hand. The hand-written version silently
 * stripped any tier added later from the logged line — the measurement would have gone
 * quiet about exactly the call a new tier was introduced to measure.
 */
export const ModelCallCountsSchema = z.record(ModelTierSchema, z.number().int().min(0));

export const LessonTimingSchema = z.object({
  lessonId: z.uuid().nullable(),
  /** `topic` is deliberately absent: it is student free text and this record goes to stdout. */
  level: LevelSchema.nullable(),
  /** WALL clock, for joining runs to a date. Never subtract an ms field from it. */
  startedAt: z.iso.datetime(),
  outcome: z.enum(["done", "error", "aborted"]),
  errorCode: ErrorCodeSchema.nullable(),
  msToPlanStarted: Millis,
  /**
   * The first `plan_step` — the first teaching content of the class, which is what §2.3's
   * speed story is actually about. `msToPlan` now means "the plan is COMPLETE", because the
   * planner streams; this is the field a baseline from before this commit has no equivalent
   * of, and the one to read in its place.
   */
  msToFirstStep: Millis,
  msToPlan: Millis,
  msToFirstVisual: Millis,
  msToDone: Millis,
  plannedSteps: z.number().int().min(0).max(MAX_STEPS),
  steps: z.array(StepTimingSchema).max(MAX_STEPS),
  failedSteps: z.number().int().min(0).max(MAX_STEPS),
  fallbackRate: z.number().min(0).max(1),
  /**
   * LOGICAL calls, not billable upstream requests: the counter sits above the retry
   * decorator, so a retried call counts once. Billable requests per tier are these plus
   * the retries, which are NOT in this record — the bench counts "retrying model call"
   * lines from the same stdout stream between two `lesson timing` lines. A `retries` field
   * here would be a column that is always zero.
   */
  modelCalls: ModelCallCountsSchema,
  repairs: z.number().int().min(0),
  /** Planner lines the parser could not use. A rising number here is a prompt problem. */
  plannerLinesSkipped: z.number().int().min(0),
  /** §3.3's `step0_divergence`: planner lines numbered 0, which the opener already owns. */
  step0Divergence: z.number().int().min(0),
  /** Lets a reader see how much of a step's wait was queueing rather than drawing. */
  visualConcurrency: z.number().int().min(1).max(MAX_STEPS),
});
export type LessonTiming = z.infer<typeof LessonTimingSchema>;

export interface TimingLogger {
  info(context: Record<string, unknown>, message: string): void;
}

export interface LessonTimingOptions {
  visualConcurrency: number;
  /** Monotonic. Defaults to `performance.now()`; a clock is injected only by tests. */
  now?: () => number;
  wallClock?: () => Date;
}

/** What the planner's line parser reports; no event carries it. */
export interface PlannerLineCounts {
  skipped: number;
  divergence: number;
}

export interface LessonTimingRecorder {
  /** Wraps the provider so the record can say how many calls the lesson asked for. */
  instrument(llm: LlmProvider): LlmProvider;
  onRepair(stepIndex: number): void;
  onPlannerLines(counts: PlannerLineCounts): void;
  observe(events: AsyncIterable<LessonEvent>, signal?: AbortSignal): AsyncGenerator<LessonEvent>;
  snapshot(): LessonTiming;
}

/** From the enum for the same reason as `emptyCounts`: a cast is how a tier goes missing. */
const ZERO_COUNTS: ModelCallCounts = (() => {
  const counts = {} as ModelCallCounts;
  for (const tier of ModelTierSchema.options) counts[tier] = 0;
  return counts;
})();

/**
 * Times one lesson and writes exactly one log line when its stream ends — on `done`, on an
 * error, and on a client disconnect alike.
 *
 * t0 is the moment this recorder is created, which the route does immediately before it
 * starts iterating. `observe` is a generator whose body does not run until the first pull,
 * so anchoring t0 inside it would silently exclude that gap; `msToPlanStarted` keeps the
 * gap visible instead of hiding it.
 */
export function startLessonTiming(
  log: TimingLogger,
  options: LessonTimingOptions,
): LessonTimingRecorder {
  const now = options.now ?? (() => performance.now());
  const startedAt = (options.wallClock ?? (() => new Date()))().toISOString();
  const t0 = now();
  const since = (): number => Math.max(0, Math.round(now() - t0));

  let counting: CountingLlmProvider | null = null;
  let lessonId: string | null = null;
  let level: LessonTiming["level"] = null;
  let outcome: LessonTiming["outcome"] = "error";
  let errorCode: ErrorCode | null = null;
  let msToPlanStarted: number | null = null;
  let msToFirstStep: number | null = null;
  let msToPlan: number | null = null;
  let msToFirstVisual: number | null = null;
  let msToDone: number | null = null;
  let plannedSteps = 0;
  let plannerLines: PlannerLineCounts = { skipped: 0, divergence: 0 };
  const repaired = new Set<number>();
  /** When each step's TEXT reached the student, which is what its picture is measured from. */
  const textAt = new Map<number, number>();
  const steps: StepTiming[] = [];

  const stepAt = (stepIndex: number, at: number, failed: boolean): void => {
    if (steps.length >= MAX_STEPS) return;
    steps.push({
      stepIndex,
      // Falls back to t0 only for a picture whose step text was never seen, which cannot
      // happen on the lesson path and would be a bug worth seeing as a large number.
      msSinceStepText: Math.max(0, at - (textAt.get(stepIndex) ?? 0)),
      repaired: repaired.has(stepIndex),
      failed,
    });
  };

  /** One clock reading per event, so two fields of the same event cannot disagree. */
  const record = (event: LessonEvent): void => {
    const at = since();
    if (event.type === "plan_started") {
      msToPlanStarted = at;
      lessonId = event.lessonId;
      level = event.level;
    } else if (event.type === "plan_step") {
      msToFirstStep ??= at;
      textAt.set(event.step.index, at);
    } else if (event.type === "plan") {
      msToPlan = at;
      plannedSteps = event.plan.steps.length;
      /**
       * Records `board_item*` ONLY, never the legacy twin.
       *
       * Under `EVENTS_LEGACY=on` every picture crosses this recorder twice. Listening to both
       * names would push a duplicate row per step and could seat `msToFirstVisual` on the
       * compatibility copy — a measurement artefact produced by a compatibility flag, which is
       * the worst kind, because the flag is meant to be invisible.
       */
    } else if (event.type === "board_item") {
      msToFirstVisual ??= at;
      stepAt(event.item.stepIndex, at, false);
    } else if (event.type === "board_item_failed") {
      stepAt(event.stepIndex, at, true);
    } else if (event.type === "error") {
      outcome = "error";
      errorCode = event.code;
    } else if (event.type === "done") {
      outcome = "done";
      msToDone = at;
    }
  };

  const snapshot = (): LessonTiming => {
    const failedSteps = steps.filter((step) => step.failed).length;
    return {
      lessonId,
      level,
      startedAt,
      outcome,
      errorCode,
      msToPlanStarted,
      msToFirstStep,
      msToPlan,
      msToFirstVisual,
      msToDone,
      plannedSteps,
      steps,
      failedSteps,
      // A blocked topic returns before any `plan`, so plannedSteps really is 0 here and
      // 0/0 would be NaN, which Zod rejects for z.number().
      fallbackRate: plannedSteps === 0 ? 0 : failedSteps / plannedSteps,
      modelCalls: counting?.counts() ?? ZERO_COUNTS,
      repairs: steps.filter((step) => step.repaired).length,
      plannerLinesSkipped: plannerLines.skipped,
      step0Divergence: plannerLines.divergence,
      visualConcurrency: options.visualConcurrency,
    };
  };

  return {
    instrument(llm) {
      counting = new CountingLlmProvider(llm);
      return counting;
    },
    onRepair(stepIndex) {
      repaired.add(stepIndex);
    },
    onPlannerLines(counts) {
      plannerLines = counts;
    },
    async *observe(events, signal) {
      try {
        for await (const event of events) {
          record(event);
          yield event;
        }
        if (signal?.aborted) outcome = "aborted";
      } catch (error) {
        // Named here rather than by the route. The route's catch runs AFTER this
        // generator's `finally` has already written the line, so a code set from out
        // there would never reach the record — it would only change a later snapshot
        // nobody reads, and the record would say "stopped for no stated reason",
        // indistinguishable from a client closing the tab.
        outcome = "error";
        errorCode = errorCodeFor(error);
        throw error;
      } finally {
        // Reads already-materialised numbers and booleans, so it cannot throw: a
        // measurement tool must never be able to end a lesson.
        log.info({ ...snapshot() }, TIMING_LOG_MESSAGE);
      }
    },
    snapshot,
  };
}
