import {
  ANSWER_VISUAL_INDEX,
  type AskQuestionRequest,
  type Level,
  type LessonEvent,
  type LessonStep,
} from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "./errorMapping";
import type { LessonDeps } from "./lessonService";
import { moderateText } from "./teacher/moderation";
import { replyToQuestion } from "./teacher/tutorReply";
import { generateVisual } from "./teacher/visualGenerator";

const DECLINE_NARRATION =
  "That is not something we can talk about in class. Let's get back to our lesson, and ask me anything about it!";

/** Streams the teacher's answer to a raised hand, plus an optional extra picture. */
export async function* answerQuestionEvents(
  deps: LessonDeps,
  lessonId: string,
  request: AskQuestionRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const work = new AbortController();
  const stop = () => work.abort();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const { plan, level, history } = deps.store.get(lessonId);
    const moderation = moderateText(deps.llm, "question", request.question, level, work.signal);
    const reply = replyToQuestion(
      deps.llm,
      {
        plan,
        level,
        history,
        stepIndex: request.currentStepIndex,
        question: request.question,
        deeper: request.deeper,
      },
      work.signal,
    );
    reply.catch(() => undefined);

    if (!(await moderation).allowed) {
      yield {
        type: "answer",
        narration: DECLINE_NARRATION,
        caption: "Back to our lesson",
        insertAfterStep: null,
        hasVisual: false,
      };
      yield { type: "done" };
      return;
    }
    const answer = await reply;
    deps.store.recordExchange(lessonId, { question: request.question, answer: answer.narration });
    const { newVisual } = answer;
    yield {
      type: "answer",
      narration: answer.narration,
      caption: answer.caption,
      insertAfterStep: newVisual ? Math.min(request.currentStepIndex, plan.steps.length - 1) : null,
      hasVisual: newVisual !== null,
    };
    if (newVisual) {
      const step: LessonStep = {
        index: ANSWER_VISUAL_INDEX,
        title: "Answer",
        narration: answer.narration,
        caption: answer.caption,
        visualBrief: newVisual.brief,
        visualKind: newVisual.kind,
      };
      yield await answerVisualEvent(deps, plan.topic, level, step, work.signal);
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "answer generation failed");
    yield errorEvent(errorCodeFor(error));
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}

async function answerVisualEvent(
  deps: LessonDeps,
  topic: string,
  level: Level,
  step: LessonStep,
  signal: AbortSignal,
): Promise<LessonEvent> {
  try {
    const visual = await generateVisual(deps.llm, topic, level, step, ANSWER_VISUAL_INDEX, signal);
    return { type: "step_visual", visual };
  } catch (error) {
    deps.log.warn({ err: error }, "answer visual failed");
    return {
      type: "step_visual_failed",
      stepIndex: ANSWER_VISUAL_INDEX,
      reason: "Could not draw this picture",
    };
  }
}
