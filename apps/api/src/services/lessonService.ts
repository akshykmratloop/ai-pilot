import { randomUUID } from "node:crypto";
import type {
  CreateLessonRequest,
  LessonEvent,
  LessonPlan,
  LessonStep,
  VisualKind,
} from "@aipilot/protocol";
import type { LlmProvider } from "../providers/llm/base";
import { errorCodeFor, errorEvent } from "./errorMapping";
import { withLegacy } from "./legacyEvents";
import { assemblePlan, startLesson } from "./lessonStart";
import type { LessonStore } from "./lessonStore";
import { drawOpenerVisual } from "./step0Hedge";
import { drawAsStepsArrive, streamVisuals } from "./stepVisuals";
import { reportPacing } from "./teacher/pacingCheck";
import type { PlannerStream, PlannerStreamResult } from "./teacher/plannerStream";
import { buildReducedPlan } from "./teacher/reducedPlan";
import type { Logger } from "./visualEvents";

export type { Logger };

export const PLANNER_FAILED_MESSAGE = "planner stream failed";

export interface LessonDeps {
  llm: LlmProvider;
  store: LessonStore;
  log: Logger;
  visualConcurrency: number;
  /**
   * Output ceiling per picture kind, from config (§3.9).
   *
   * On deps rather than read where it is used, because a service that reads the environment is
   * a service that cannot be tested at another value.
   */
  visualMaxTokens: Record<VisualKind, number>;
  /**
   * Which producer draws a picture: `html` or `scene` (§3.1's kill switch, config default `html`).
   *
   * On deps for the same reason as the ceilings, and it matters more here: the 1.8a gate runs the
   * same corpus through both values, so a service that read the environment could not be pointed at
   * the other one without restarting the process.
   */
  visualFormat: "scene" | "html";
  /** §3.9's scene ceiling, a single number because a scene has no `VisualKind`. */
  sceneMaxTokens: number;
  /** Caps an unterminated planner line, so a model that emits no newline cannot grow a buffer forever. */
  plannerLineMaxBytes: number;
  /** How long after `plan_started` step 0's picture may take before a second call races it. */
  step0HedgeMs: number;
  /**
   * Emit the retired `step_visual*` events alongside `board_item*`, for one release.
   *
   * Read at the YIELD sites rather than inside `drawStep`, because `VisualJob` resolves to a
   * single event and the step-0 hedge picks its winner by event type — making a job return two
   * events would break both.
   */
  eventsLegacy: boolean;
  /** Set by the timing recorder; absent when nothing is measuring this lesson. */
  onRepair?: (stepIndex: number) => void;
  /**
   * A picture stopped at its output ceiling instead of finishing, by kind.
   *
   * Ships with the per-kind ceilings it guards: lowering svg from 8000 to 3500 is only safe if
   * hitting the new number is visible, because a truncated picture is a broken one (K3).
   */
  onVisualTruncated?: (kind: VisualKind | "scene") => void;
  /** Skipped lines and step-0 divergence, which no event carries. Set by the recorder. */
  onPlannerLines?: (result: PlannerStreamResult) => void;
}

/**
 * The plan, step by step, with each picture starting as its step arrives.
 *
 * `plan` is emitted when the planner's last line closes, which is now AFTER every
 * `plan_step` and possibly after several `step_visual`s. That reordering is the deliverable:
 * the student is taught from the first step instead of from the finished plan.
 */
async function* teachPlan(
  deps: LessonDeps,
  request: CreateLessonRequest,
  lessonId: string,
  step0: LessonStep,
  picture0: Promise<LessonEvent>,
  planner: PlannerStream,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const steps: LessonStep[] = [];
  let plan: LessonPlan | null = null;
  const drawing = drawAsStepsArrive(deps, request.topic, request, planner.steps, signal, picture0);
  for await (const item of drawing) {
    if (item.kind === "step") {
      steps.push(item.step);
      yield { type: "plan_step", step: item.step };
    } else if (item.kind === "visual") {
      yield* withLegacy(item.event, deps.eventsLegacy);
    } else {
      if (item.error !== null) deps.log.warn({ err: item.error }, PLANNER_FAILED_MESSAGE);
      deps.onPlannerLines?.(planner.result());
      plan = await finishPlan(deps, request, lessonId, step0, steps, planner, signal);
      // Measured, not enforced: the class is already being taught by the time this runs, and
      // `pacingCheck.ts` says why a budget miss is a prompt problem rather than a bad step.
      reportPacing(deps.log, plan.steps, request.level, request.lang);
      deps.store.save(plan, request.level, request.lang, request.style);
      yield { type: "plan", plan };
    }
  }
  // Only the reduced plan invents steps after the drawing loop has closed its source, so
  // only it needs a second pass. The normal path drew every step as it arrived.
  if (plan?.reduced === true) {
    // The second of the two yield sites for pictures. Easy to miss, and a legacy consumer on
    // a reduced plan would have seen no `step_visual` at all.
    for await (const event of streamVisuals(
      deps,
      request.topic,
      request,
      plan.steps.slice(1),
      signal,
    )) {
      yield* withLegacy(event, deps.eventsLegacy);
    }
  }
}

/**
 * One usable planner line is enough for a real class (opener + 1 = `steps.min(2)`). None at
 * all — a stream that failed, or wrote only noise — falls back to the reduced plan so the
 * lesson still finishes (§3.3, G5/K1).
 */
function finishPlan(
  deps: LessonDeps,
  request: CreateLessonRequest,
  lessonId: string,
  step0: LessonStep,
  steps: readonly LessonStep[],
  planner: PlannerStream,
  signal: AbortSignal,
): Promise<LessonPlan> {
  if (steps.length > 0) {
    const plan = assemblePlan(lessonId, request.topic, step0, steps, planner.result().header);
    return Promise.resolve(plan);
  }
  return buildReducedPlan(
    deps.llm,
    lessonId,
    request.topic,
    request.level,
    request.lang,
    step0,
    request.style,
    signal,
  );
}

/** Streams a whole class: step 0 first, then each step and its picture as they arrive. */
export async function* createLessonEvents(
  deps: LessonDeps,
  request: CreateLessonRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const work = new AbortController();
  const stop = () => work.abort();
  signal.addEventListener("abort", stop, { once: true });
  /** Hoisted so the `finally` can drop a record that never reached a plan. */
  let opened: string | null = null;
  try {
    const startedAt = performance.now();
    const lessonId = randomUUID();
    /*
     * The record opens here, with `plan: null`, seconds before `save()` fills it.
     *
     * Step 0's picture is drawn by the opener and reaches the store while the planner is still
     * writing, so without a record already open the first picture a student ever sees would be
     * the one picture a resumed class could not show. `get()` still throws while the plan is
     * null, so every 404 guard behaves exactly as it did.
     */
    deps.store.open(lessonId, request.level, request.lang, request.style);
    opened = lessonId;
    // First thing on the wire, before any model call: the board writes the topic in chalk
    // instead of shimmering for as long as the plan takes.
    yield {
      type: "plan_started",
      lessonId,
      topic: request.topic,
      level: request.level,
      lang: request.lang,
      style: request.style,
    };

    const { verdict, opener, planner } = startLesson(
      deps,
      request.topic,
      request.level,
      request.lang,
      request.style,
      work.signal,
    );

    // The gate is on USING the opener's words, not on issuing the call: all three ran in
    // parallel, so a blocked topic is refused before anything is spoken or drawn.
    const moderation = await verdict;
    if (!moderation.allowed) {
      yield errorEvent("topic_not_allowed", request.lang, moderation.reason);
      return;
    }

    // Step 0 reaches the student here, while the planner is still writing the rest.
    const step0 = await opener;
    yield { type: "plan_step", step: step0 };

    // The hedge window runs from `plan_started`, per §3.3 — not from this line. The opener's
    // own latency is part of the wait the window exists to bound.
    const hedgeIn = Math.max(0, deps.step0HedgeMs - (performance.now() - startedAt));
    const picture0 = drawOpenerVisual(deps, request.topic, request, step0, work.signal, hedgeIn);
    picture0.catch(() => undefined);

    yield* teachPlan(deps, request, lessonId, step0, picture0, planner, work.signal);
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "lesson generation failed");
    yield errorEvent(errorCodeFor(error), request.lang);
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
    /*
     * A lesson that never reached a plan leaves nothing behind.
     *
     * `discard` only removes a planless record, so this is a no-op for every class that finished
     * — and the one thing that stops a blocked topic, or a reload before the plan closed, from
     * holding the student's own words in memory for the full TTL.
     */
    if (opened !== null) deps.store.discard(opened);
  }
}
