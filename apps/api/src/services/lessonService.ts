import { randomUUID } from "node:crypto";
import type { CreateLessonRequest, LessonEvent } from "@aipilot/protocol";
import type { LlmProvider } from "../providers/llm/base";
import { errorCodeFor, errorEvent } from "./errorMapping";
import { reconcile, startLesson } from "./lessonStart";
import type { LessonStore } from "./lessonStore";
import { drawStep, streamVisuals } from "./stepVisuals";
import type { Logger } from "./visualEvents";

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

    const { verdict, opener, planned } = startLesson(
      deps.llm,
      lessonId,
      request.topic,
      request.level,
      work.signal,
    );

    // The gate is on USING the opener's words, not on issuing the call: all three ran in
    // parallel, so a blocked topic is refused before anything is spoken or drawn.
    const moderation = await verdict;
    if (!moderation.allowed) {
      yield errorEvent("topic_not_allowed", moderation.reason);
      return;
    }

    // Step 0 reaches the student here, while the planner is still writing the rest.
    const step0 = await opener;
    yield { type: "plan_step", step: step0 };

    // ...and its picture starts drawing immediately, racing the planner rather than queueing
    // behind it. This race IS the win in this commit: without it the first picture could not
    // be emitted before `plan`, however early step 0 itself arrived.
    const picture0 = drawStep(deps, request.topic, request, step0, work.signal)();
    picture0.catch(() => undefined);

    // Raced against the plan, not awaited after it. Emitting the picture only once the plan
    // had landed would have thrown the win away: the planner is the slow call, so step 0's
    // picture is usually ready first and would have sat here waiting for it.
    const first = await Promise.race([
      picture0.then((event) => ({ picture: event })),
      planned.then(() => ({ picture: null })),
    ]);
    if (first.picture !== null) yield first.picture;

    const plan = reconcile(step0, await planned);
    deps.store.save(plan, request.level);
    for (const step of plan.steps.slice(1)) yield { type: "plan_step", step };
    yield { type: "plan", plan };

    if (first.picture === null) yield await picture0;
    yield* streamVisuals(deps, plan.topic, request, plan.steps.slice(1), work.signal);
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
