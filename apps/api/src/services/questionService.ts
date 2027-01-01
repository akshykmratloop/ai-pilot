import { randomUUID } from "node:crypto";
import {
  ANSWER_VISUAL_INDEX,
  strings,
  type AskQuestionRequest,
  type LangCode,
  type Level,
  type LessonEvent,
  type LessonStep,
  DEFAULT_STYLE,
} from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "./errorMapping";
import { resolveStyle } from "./teacher/styles/registry";
import { withLegacy } from "./legacyEvents";
import type { LessonDeps } from "./lessonService";
import { moderateText } from "./teacher/moderation";
import { replyToQuestion } from "./teacher/tutorReply";
import { generateVisual, visualBudget } from "./teacher/visualGenerator";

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
  /**
   * Hoisted so the catch below can answer in the lesson's language. The `en` seed is reachable
   * only when the store lookup itself threw — in which case there is no lesson whose language
   * could have been used, and the message is `lesson_not_found`.
   */
  let lang: LangCode = "en";
  try {
    const stored = deps.store.get(lessonId);
    const { plan, level, history } = stored;
    lang = stored.lang;
    const copy = strings(lang).api;
    const moderation = moderateText(
      deps.llm,
      "question",
      request.question,
      level,
      lang,
      work.signal,
    );
    const reply = replyToQuestion(
      deps.llm,
      {
        plan,
        level,
        lang,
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
        narration: copy.declineNarration,
        caption: copy.declineCaption,
        insertAfterStep: null,
        hasVisual: false,
      };
      yield { type: "done" };
      return;
    }
    const answer = await reply;
    const { newVisual } = answer;
    /**
     * The caption and the brief are recorded, not only the words.
     *
     * They are the two things a repair of this answer's picture used to invent: `BoardItemSchema`
     * carries neither, so before this a redraw got a generic caption and a generic brief while the
     * real ones had simply never been kept. They are in scope right here and nowhere later.
     */
    deps.store.recordExchange(lessonId, {
      question: request.question,
      answer: answer.narration,
      caption: answer.caption,
      visualBrief: newVisual?.brief ?? null,
    });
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
        title: copy.answerTitle,
        narration: answer.narration,
        caption: answer.caption,
        visualBrief: newVisual.brief,
        visualKind: newVisual.kind,
        // An answer has no planned step to inherit from, so the lesson-level choice decides;
        // "auto" here means the student never picked one, and the default is the honest answer.
        style: resolveStyle(stored.style, DEFAULT_STYLE),
        labels: [],
      };
      yield* withLegacy(
        await answerVisualEvent(deps, plan.topic, level, lang, step, work.signal),
        deps.eventsLegacy,
      );
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "answer generation failed");
    yield errorEvent(errorCodeFor(error), lang);
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}

async function answerVisualEvent(
  deps: LessonDeps,
  topic: string,
  level: Level,
  lang: LangCode,
  step: LessonStep,
  signal: AbortSignal,
): Promise<LessonEvent> {
  /**
   * `origin: "talk"` is what now marks this as an answer's picture. `stepIndex` keeps the
   * reserved index for one release so the legacy twin and the client's existing repair URL
   * still line up; 1.9 moves it to the step the answer sits after, and nothing branching on
   * `origin` has to change when it does.
   */
  const identity = {
    visualId: randomUUID(),
    stepIndex: ANSWER_VISUAL_INDEX,
    origin: "talk" as const,
  };
  try {
    const item = await generateVisual(
      deps.llm,
      visualBudget(deps),
      topic,
      level,
      lang,
      step,
      identity,
      signal,
    );
    return { type: "board_item", item };
  } catch (error) {
    deps.log.warn({ err: error, visualId: identity.visualId }, "answer visual failed");
    return { type: "board_item_failed", ...identity, reason: strings(lang).api.visualFailed };
  }
}
