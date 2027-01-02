import {
  isHtmlVisual,
  strings,
  type ApiStrings,
  type BoardItem,
  type ExchangeTurn,
  type LangCode,
  type LessonEvent,
  type LessonPlan,
  type LessonStep,
  type StyleId,
  DEFAULT_STYLE,
} from "@aipilot/protocol";
import { errorCodeFor, errorEvent } from "../errorMapping";
import { withLegacy } from "../legacyEvents";
import type { LessonDeps } from "../lessonService";
import { resolveStyle } from "./styles/registry";
import { produceVisual } from "./produceVisual";

/**
 * Drawing a step's picture again — the shell a repair and a restyle both use.
 *
 * Extracted when the restyle route arrived, because the two differ in exactly three things and
 * share everything else: whether a runtime-error hint goes into the prompt, whether the style is
 * overridden, and which `visualId` the result is emitted under. Keeping the shell in one place is
 * what stops the two paths from drifting into reporting failures differently.
 */

/** What the caller wants redrawn, and how it differs from the stored step. */
export interface RedrawRequest {
  /**
   * The id the new picture is emitted under.
   *
   * A repair passes the id it is repairing, which is what makes it the SAME picture and lets the
   * client replace in place. A restyle passes a fresh one, because reusing the id would mark the
   * slot `repaired` (`reducer.board.ts:16-19`) and burn the one repair a picture gets — a student
   * who changed the look would silently lose the crash protection for it.
   */
  visualId: string;
  /**
   * The id of the picture being redrawn FROM, which for a restyle is not the id it comes back
   * under.
   *
   * Carried separately because `visualId` above is the emission id: a restyle mints a fresh one,
   * and without this the source picture — the one holding the style and the technique the student
   * is actually looking at — would be unreachable in the store.
   */
  sourceVisualId: string;
  /** Where the step's content comes from: a plan step, or the last answer. */
  origin: "plan" | "talk";
  /** Overrides the step's stored style. A restyle always sets it; a repair only after one. */
  style?: StyleId | undefined;
  /** The browser error that prompted a repair. Absent for a restyle: nothing broke. */
  runtimeError?: string | undefined;
}

/**
 * The step a redraw draws.
 *
 * Branches on `origin`, not on `stepIndex === ANSWER_VISUAL_INDEX` as it did before. The old
 * test could not tell an answer's picture from a plan step's once an answer stopped living at a
 * reserved index, so a talk-origin repair would have redrawn `plan.steps[stepIndex]` — a real
 * step, with the wrong content, replacing a picture the student was looking at.
 *
 * An answer has no stored step to redraw, so it is rebuilt — but it is no longer GUESSED at. The
 * exchange supplies the narration, the real caption and the real brief, and the stored board item
 * supplies the style and the technique the picture was actually drawn in. The fallbacks below are
 * reached only when the item is gone (evicted, or never stored because the lesson predates the
 * store), and the copy says so rather than pretending it was the student's picture.
 */
function stepToRedraw(
  plan: LessonPlan,
  history: readonly ExchangeTurn[],
  stepIndex: number,
  request: RedrawRequest,
  source: BoardItem | undefined,
  copy: ApiStrings,
  style: StyleId,
): LessonStep | undefined {
  if (request.origin === "talk") {
    const lastExchange = history[history.length - 1];
    if (!lastExchange) return undefined;
    return {
      index: stepIndex,
      title: copy.answerTitle,
      narration: lastExchange.answer,
      caption: lastExchange.caption,
      visualBrief: lastExchange.visualBrief ?? copy.answerBrief,
      // Only an HTML body has a `kind`; a scene body is its own format with no svg/canvas/three
      // distinction. A scene-sourced redraw therefore falls back to `svg`, which is correct while
      // `VISUAL_FORMAT` defaults to `html` and the redraw path produces an HTML visual.
      visualKind: source !== undefined && isHtmlVisual(source) ? source.body.kind : "svg",
      style: source?.style ?? style,
      labels: [],
    };
  }
  return stepIndex < plan.steps.length ? plan.steps[stepIndex] : undefined;
}

/** Streams one regenerated visual for a step, under the id the caller chose. */
export async function* redrawVisualEvents(
  deps: LessonDeps,
  lessonId: string,
  stepIndex: number,
  request: RedrawRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  const work = new AbortController();
  const stop = () => work.abort();
  signal.addEventListener("abort", stop, { once: true });
  const identity = { visualId: request.visualId, stepIndex, origin: request.origin };
  const failed = (reason: string): LessonEvent => ({
    type: "board_item_failed",
    ...identity,
    reason,
  });
  /** Hoisted for the catch, exactly as in `questionService` — see the note there. */
  let lang: LangCode = "en";
  try {
    const stored = deps.store.get(lessonId);
    const { plan, level, history } = stored;
    lang = stored.lang;
    const step = stepToRedraw(
      plan,
      history,
      stepIndex,
      request,
      deps.store.findItem(lessonId, request.sourceVisualId),
      strings(lang).api,
      resolveStyle(stored.style, DEFAULT_STYLE),
    );
    if (!step) {
      yield* withLegacy(failed(strings(lang).api.repairFailed), deps.eventsLegacy);
      yield { type: "done" };
      return;
    }
    /* The override is applied here rather than inside `stepToRedraw`, so the answer branch's
       own fallback stays the answer's fallback and is not silently overwritten by it. */
    const styled = request.style ? { ...step, style: request.style } : step;

    try {
      const item = await produceVisual(deps, plan.topic, level, lang, styled, identity, {
        signal: work.signal,
        /* `exactOptionalPropertyTypes` is off, so an absent runtimeError arrives as `undefined`
           rather than as a missing key — which is what `produceVisual` checks for. */
        ...(request.runtimeError !== undefined ? { runtimeError: request.runtimeError } : {}),
      });
      yield* withLegacy({ type: "board_item", item }, deps.eventsLegacy);
    } catch (error) {
      deps.log.warn({ err: error, stepIndex, visualId: identity.visualId }, "redraw visual failed");
      yield* withLegacy(failed(strings(lang).api.repairFailed), deps.eventsLegacy);
    }
    yield { type: "done" };
  } catch (error) {
    if (signal.aborted) return;
    deps.log.warn({ err: error }, "redraw stream failed");
    yield errorEvent(errorCodeFor(error), lang);
  } finally {
    signal.removeEventListener("abort", stop);
    work.abort();
  }
}
