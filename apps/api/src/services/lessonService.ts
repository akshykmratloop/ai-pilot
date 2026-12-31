import { randomUUID } from "node:crypto";
import type { CreateLessonRequest, LessonEvent, LessonPlan } from "@aipilot/protocol";
import type { LlmProvider } from "../providers/llm/base";
import { errorCodeFor, errorEvent } from "./errorMapping";
import type { LessonStore } from "./lessonStore";
import { moderateText } from "./teacher/moderation";
import { planLesson } from "./teacher/planner";
import { generateVisual } from "./teacher/visualGenerator";
import { createLimiter, inCompletionOrder, type Logger } from "./visualEvents";

export type { Logger };

export interface LessonDeps {
  llm: LlmProvider;
  store: LessonStore;
  log: Logger;
  visualConcurrency: number;
  /** Set by the timing recorder; absent when nothing is measuring this lesson. */
  onRepair?: (stepIndex: number) => void;
}

/** Streams a whole class: plan first, then each step's picture as it finishes. */
export async function* createLessonEvents(
  deps: LessonDeps,
  request: CreateLessonRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const work = new AbortController();
  const stop = () => work.abort();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const lessonId = randomUUID();
    // First thing on the wire, before any model call: the board writes the topic in chalk
    // instead of shimmering for as long as the plan takes.
    yield { type: "plan_started", lessonId, topic: request.topic, level: request.level };

    const moderation = moderateText(deps.llm, "topic", request.topic, request.level, work.signal);
    const planning = planLesson(deps.llm, lessonId, request.topic, request.level, work.signal);
    planning.catch(() => undefined);

    const verdict = await moderation;
    if (!verdict.allowed) {
      yield errorEvent("topic_not_allowed", verdict.reason);
      return;
    }
    const plan = await planning;
    deps.store.save(plan, request.level);
    yield { type: "plan", plan };
    yield* streamStepVisuals(deps, plan, request, work.signal);
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "lesson generation failed");
    yield errorEvent(errorCodeFor(error));
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}

function streamStepVisuals(
  deps: LessonDeps,
  plan: LessonPlan,
  request: CreateLessonRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const limit = createLimiter(deps.visualConcurrency);
  const jobs = plan.steps.map((step) =>
    limit(async (): Promise<LessonEvent> => {
      try {
        const visual = await generateVisual(
          deps.llm,
          plan.topic,
          request.level,
          step,
          step.index,
          signal,
          undefined,
          deps.onRepair,
        );
        return { type: "step_visual", visual };
      } catch (error) {
        deps.log.warn({ err: error, stepIndex: step.index }, "step visual failed");
        return {
          type: "step_visual_failed",
          stepIndex: step.index,
          reason: "Could not draw this step",
        };
      }
    }),
  );
  return inCompletionOrder(jobs);
}
