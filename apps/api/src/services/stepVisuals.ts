import { randomUUID } from "node:crypto";
import {
  strings,
  type CreateLessonRequest,
  type LessonEvent,
  type LessonStep,
} from "@aipilot/protocol";
import type { LessonDeps } from "./lessonService";
import { generateVisual, visualBudget } from "./teacher/visualGenerator";
import { createLimiter, inCompletionOrder } from "./visualEvents";

/** Drawing the pictures, kept out of `lessonService` so the generator there stays a shell. */

export type VisualJob = () => Promise<LessonEvent>;

/**
 * One picture. Resolves to the failure event rather than rejecting, so one dead step is a
 * fallback card and never a dead lesson.
 */
export function drawStep(
  deps: LessonDeps,
  topic: string,
  request: CreateLessonRequest,
  step: LessonStep,
  signal: AbortSignal,
): VisualJob {
  return async () => {
    /**
     * Minted BEFORE the model is called, so a picture that fails still has a name: the failure
     * event carries it, and 1.11 can retry that specific picture rather than guessing from an
     * index. The step-0 hedge calls this twice and so mints two ids on purpose — the loser is
     * aborted, and a shared id would make the two racers indistinguishable.
     */
    const visualId = randomUUID();
    try {
      const item = await generateVisual(
        deps.llm,
        visualBudget(deps),
        topic,
        request.level,
        request.lang,
        step,
        { visualId, stepIndex: step.index, origin: "plan" },
        signal,
        undefined,
        deps.onRepair,
      );
      return { type: "board_item", item };
    } catch (error) {
      deps.log.warn({ err: error, stepIndex: step.index, visualId }, "step visual failed");
      return {
        type: "board_item_failed",
        visualId,
        stepIndex: step.index,
        origin: "plan",
        reason: strings(request.lang).api.stepVisualFailed,
      };
    }
  };
}

/**
 * Starts every step's picture at once (up to the concurrency cap) and yields them as they
 * finish. For a CLOSED set of steps — a stored lesson being redrawn, or any caller that
 * already holds the whole plan.
 */
export function streamVisuals(
  deps: LessonDeps,
  topic: string,
  request: CreateLessonRequest,
  steps: readonly LessonStep[],
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const limit = createLimiter(deps.visualConcurrency);
  return inCompletionOrder(
    steps.map((step) => limit(drawStep(deps, topic, request, step, signal))),
  );
}

/** What the interleaved drawing loop reports, in the order it happens. */
export type DrawingItem =
  | { kind: "step"; step: LessonStep }
  | { kind: "visual"; event: LessonEvent }
  /** The step source ended. `error` is null when it ended of its own accord. */
  | { kind: "steps_ended"; error: unknown };

type Arrival =
  | { tag: "source"; result: IteratorResult<LessonStep>; error: unknown }
  | { tag: "visual"; key: number; event: LessonEvent };

const DONE: IteratorResult<LessonStep> = { done: true, value: undefined };

/**
 * Merges two async sources: steps arriving from the streaming planner, and pictures
 * finishing. Step k's picture starts the moment its line closes, so later pictures are drawn
 * during the earlier steps' narration instead of in a second wave after the plan.
 *
 * A failure of the step source is REPORTED, not thrown: pictures already in flight for the
 * steps that did arrive keep going and still reach the student. Throwing here would have
 * discarded them, which is the dead-lesson shape this work exists to remove.
 *
 * `seed` is step 0's picture, already started by the hedge before this loop begins. It is
 * raced here rather than awaited by the caller: awaiting it first would make a finished
 * picture sit unsent behind whatever the planner is still writing.
 */
export async function* drawAsStepsArrive(
  deps: LessonDeps,
  topic: string,
  request: CreateLessonRequest,
  steps: AsyncIterable<LessonStep>,
  signal: AbortSignal,
  seed?: Promise<LessonEvent>,
): AsyncGenerator<DrawingItem> {
  const limit = createLimiter(deps.visualConcurrency);
  const iterator = steps[Symbol.asyncIterator]();
  const drawing = new Map<number, Promise<Arrival>>();
  let nextKey = 0;
  if (seed !== undefined) {
    drawing.set(
      0,
      seed.then((event) => ({ tag: "visual", key: 0, event })),
    );
  }

  const pull = (): Promise<Arrival> =>
    iterator.next().then(
      (result) => ({ tag: "source", result, error: null }),
      (error: unknown) => ({ tag: "source", result: DONE, error }),
    );

  const start = (step: LessonStep): void => {
    const key = (nextKey += 1);
    drawing.set(
      key,
      limit(drawStep(deps, topic, request, step, signal)).then((event) => ({
        tag: "visual",
        key,
        event,
      })),
    );
  };

  let source: Promise<Arrival> | null = pull();
  try {
    while (source !== null || drawing.size > 0) {
      const racing = source === null ? [...drawing.values()] : [source, ...drawing.values()];
      const arrival = await Promise.race(racing);
      if (arrival.tag === "visual") {
        drawing.delete(arrival.key);
        yield { kind: "visual", event: arrival.event };
      } else if (arrival.result.done === true) {
        source = null;
        yield { kind: "steps_ended", error: arrival.error };
      } else {
        // Started BEFORE the yield, so the picture is already drawing while the consumer
        // is still handling the step's text.
        start(arrival.result.value);
        source = pull();
        yield { kind: "step", step: arrival.result.value };
      }
    }
  } finally {
    // Closed early (an abort, or a consumer that stopped pulling): tell the planner stream
    // to stop so its model call is cancelled rather than left running.
    await iterator.return?.();
  }
}
