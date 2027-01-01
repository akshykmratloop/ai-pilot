import {
  LessonPlanSchema,
  type ChangeLanguageRequest,
  type LangCode,
  type LessonEvent,
  type LessonPlan,
  type LessonStep,
} from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "../errorMapping";
import { withLegacy } from "../legacyEvents";
import type { LessonDeps } from "../lessonService";
import { streamVisuals } from "../stepVisuals";
import { streamPlanSteps } from "./plannerStream";
import { REPLAN_SYSTEM, replanPrompt } from "./prompts/planner";

/**
 * Teaching the rest of a class in another language (C4).
 *
 * What it does NOT do is translate. The steps from `fromStepIndex` on are re-planned natively in
 * the new language, because a translated English lesson plan is not a Hindi lesson — the examples,
 * the order and the words a Hindi teacher would reach for are different, which is what C2 asks
 * for. The consequence is visible and is meant to be: the titles of the remaining steps change,
 * `plan.replacedFrom` says from where, and the client shows it.
 *
 * Steps already taught are never touched. Re-planning them would rewrite a lesson the student has
 * already sat through, and their pictures carry their own `lang` so the board keeps shaping them
 * correctly after the switch.
 */

/** A plan must keep at least two steps and at most eight, whatever the student asks for. */
const MIN_PLAN_STEPS = 2;
const MAX_PLAN_STEPS = 8;

/**
 * How many steps to write, so the class stays the length the student can see on the rail.
 *
 * Asking for "the rest of the plan" is not enough on its own: a switch at the last step would
 * ask for one, and a one-step tail added to one taught step is a plan of two — which is the
 * floor, so the request is widened rather than allowed to fail schema validation after the model
 * has already been paid.
 */
export function stepsToWrite(totalSteps: number, fromStepIndex: number): number {
  const remaining = Math.max(1, totalSteps - fromStepIndex);
  const ceiling = MAX_PLAN_STEPS - fromStepIndex;
  const floor = Math.max(1, MIN_PLAN_STEPS - fromStepIndex);
  return Math.min(Math.max(remaining, floor), ceiling);
}

function assemble(
  previous: LessonPlan,
  kept: readonly LessonStep[],
  written: readonly LessonStep[],
  lang: LangCode,
  fromStepIndex: number,
  header: { title: string; summary: string } | null,
): LessonPlan {
  return LessonPlanSchema.parse({
    lessonId: previous.lessonId,
    topic: previous.topic,
    // The previous title is in the previous language. Keeping it is the honest fallback when
    // the model wrote no header line — a fabricated translation would be a worse answer.
    title: header?.title ?? previous.title,
    summary: header?.summary ?? previous.summary,
    steps: [...kept, ...written],
    lang,
    replacedFrom: fromStepIndex,
    ...(previous.reduced === true ? { reduced: true } : {}),
  });
}

/**
 * Streams the replacement: every new step as it is written, then the whole plan, then its
 * pictures.
 *
 * The plan is emitted before the pictures so the rail re-renders at once instead of waiting on
 * the first drawing, and the pictures are drawn as a closed set because by then every step that
 * needs one is known.
 */
export async function* replanFromEvents(
  deps: LessonDeps,
  lessonId: string,
  request: ChangeLanguageRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const work = new AbortController();
  const stop = () => work.abort();
  signal.addEventListener("abort", stop, { once: true });
  /** Hoisted for the catch, exactly as in `repairService` — the error has to be in some language. */
  let lang: LangCode = "en";
  try {
    const stored = deps.store.get(lessonId);
    lang = stored.lang;
    const { plan, level } = stored;

    // Already in that language: a chip the student pressed twice costs nothing and changes
    // nothing. Saying `done` is the whole answer; the client's state is already correct.
    if (request.lang === stored.lang) {
      yield { type: "done" };
      return;
    }

    // Clamped, not rejected: a request past the end of a plan that has since shrunk is a stale
    // client, and continuing from the last step is what it meant.
    const fromStepIndex = Math.min(request.fromStepIndex, Math.max(0, plan.steps.length - 1));
    const kept = plan.steps.slice(0, fromStepIndex);

    const stream = streamPlanSteps({
      llm: deps.llm,
      topic: plan.topic,
      level,
      lang: request.lang,
      log: deps.log,
      maxLineBytes: deps.plannerLineMaxBytes,
      request: {
        system: REPLAN_SYSTEM,
        prompt: replanPrompt(
          plan.topic,
          level,
          request.lang,
          kept.map((step) => step.title),
          fromStepIndex,
          stepsToWrite(plan.steps.length, fromStepIndex),
          stored.style,
        ),
      },
      style: stored.style,
      firstStepIndex: fromStepIndex,
      maxSteps: stepsToWrite(plan.steps.length, fromStepIndex),
      signal: work.signal,
    });

    const written: LessonStep[] = [];
    for await (const step of stream.steps) {
      written.push(step);
      yield { type: "plan_step", step };
    }

    lang = request.lang;
    const next = assemble(plan, kept, written, request.lang, fromStepIndex, stream.result().header);
    deps.store.replacePlan(lessonId, next, request.lang, fromStepIndex);
    yield { type: "plan", plan: next };

    const visuals = streamVisuals(
      deps,
      plan.topic,
      { topic: plan.topic, level, lang: request.lang, style: stored.style },
      written,
      work.signal,
    );
    for await (const event of visuals) {
      yield* withLegacy(event, deps.eventsLegacy);
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "language switch failed");
    yield errorEvent(errorCodeFor(error), lang);
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}
