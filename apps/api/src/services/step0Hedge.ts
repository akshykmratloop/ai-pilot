import type { CreateLessonRequest, LessonEvent, LessonStep } from "@aipilot/protocol";
import type { LessonDeps } from "./lessonService";
import { drawStep } from "./stepVisuals";

/**
 * Step 0's picture is the first thing the student sees, and §3.3 gives it a hedge: if it has
 * not arrived within the window, a second call races the first and whichever draws first
 * wins.
 *
 * In its own file so `lessonService.ts` stays a generator shell, and because the part worth
 * reading is the abort: the loser is CANCELLED, not merely ignored. The call was made and
 * the budget guard already charged it, but output nobody will look at is still paid for by
 * the token, so there is no reason to let it finish.
 */

export const HEDGE_MESSAGE = "step 0 visual hedged";

/** Resolves to null after `ms`; `cancel` stops the timer so a finished lesson can exit. */
function after(ms: number): { promise: Promise<null>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
    // Belt and braces with `cancel`: a pending hedge clock must never be the reason a
    // process or a test run stays alive.
    timer.unref();
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/**
 * The first of the two that actually DREW something. `drawStep` resolves to a failure event
 * rather than rejecting, so "first to settle" is not the same as "first to succeed" — and a
 * fallback card arriving first must not beat a real picture that is still coming.
 */
async function firstDrawn(
  primary: Promise<LessonEvent>,
  hedged: Promise<LessonEvent>,
): Promise<LessonEvent> {
  const left = primary.then((event) => ({ event, other: hedged }));
  const right = hedged.then((event) => ({ event, other: primary }));
  const first = await Promise.race([left, right]);
  if (first.event.type === "step_visual") return first.event;
  const other = await first.other;
  // Both failed: report the first one, so the event the student gets is the earlier truth.
  return other.type === "step_visual" ? other : first.event;
}

/**
 * Draws step 0, hedging after `hedgeInMs`. Both calls run under controllers chained to the
 * lesson's own signal, so a client disconnect aborts both racers rather than only the loser.
 */
export async function drawOpenerVisual(
  deps: LessonDeps,
  topic: string,
  request: CreateLessonRequest,
  step: LessonStep,
  signal: AbortSignal,
  hedgeInMs: number,
): Promise<LessonEvent> {
  const firstCall = new AbortController();
  const secondCall = new AbortController();
  const stopAll = (): void => {
    firstCall.abort();
    secondCall.abort();
  };
  signal.addEventListener("abort", stopAll, { once: true });
  const clock = after(hedgeInMs);
  try {
    const primary = drawStep(deps, topic, request, step, firstCall.signal)();
    const early = await Promise.race([primary, clock.promise]);
    if (early !== null) return early;

    deps.log.warn({ stepIndex: step.index, hedgeInMs }, HEDGE_MESSAGE);
    const hedged = drawStep(deps, topic, request, step, secondCall.signal)();
    const winner = await firstDrawn(primary, hedged);
    stopAll();
    return winner;
  } finally {
    clock.cancel();
    signal.removeEventListener("abort", stopAll);
  }
}
