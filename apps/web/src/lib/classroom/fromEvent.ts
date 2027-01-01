import type { LessonEvent } from "../sse/stream";
import { LESSON_SCOPE, mark } from "../perf/marks";
import type { ClassroomAction } from "./reducer.actions";
import { actions } from "./reducer.actions";

/**
 * Turning one lesson event into one classroom action.
 *
 * Its own module since task 1.12, because a RESUMED class goes through exactly this function too:
 * the server replays a stored class as the same events a fresh subscriber would have seen, so the
 * classroom is rebuilt by the live path rather than by a second rehydrate path beside it. A second
 * path is how a resumed class drifts from a fresh one in ways nobody notices until a student is
 * looking at it.
 */

/**
 * Which stream an event arrived on.
 *
 * A boolean was enough while only two existed. The language switch is a third: it carries
 * `plan_step` and `plan` like a lesson — they are the replacement class — but no
 * `plan_started`, and it must not re-fire the first-step timing mark, because the student was
 * taught something minutes ago and a second mark would report a first picture that never was.
 */
export type StreamKind = "lesson" | "answer" | "language";

/** Makes the switch below exhaustive at COMPILE time: a `default: return null` is what let
 *  `board_item` — and any future variant — be dropped without a word. */
function assertNever(event: never): never {
  throw new Error(`Unhandled lesson event: ${JSON.stringify(event)}`);
}

export function toAction(event: LessonEvent, kind: StreamKind): ClassroomAction | null {
  // A replacement plan is still a plan; an answer's stream carries neither.
  const carriesPlan = kind === "lesson" || kind === "language";
  switch (event.type) {
    case "plan_started":
      return kind === "lesson"
        ? actions.planStarted(event.lessonId, event.topic, event.level, event.lang)
        : null;
    case "plan_step":
      return carriesPlan ? actions.planStep(event.step) : null;
    case "plan":
      if (!carriesPlan) return null;
      // Since the planner streams, this means "the plan is COMPLETE" — not "the first
      // content arrived", which it used to mean and which is now `first-step-received`.
      mark("plan-received", LESSON_SCOPE);
      return actions.plan(event.plan);
    case "board_item":
      return actions.boardItem(event.item);
    case "board_item_failed":
      return actions.boardItemFailed(event.visualId, event.stepIndex, event.origin, event.reason);
    case "answer":
      return actions.answer(event.narration, event.caption, event.insertAfterStep, event.hasVisual);
    case "done":
      return actions.done();
    case "error":
      return actions.error(event.code, event.message);
    // Ignored on purpose, and listed rather than left to a default: the server still emits the
    // unnamed pair beside the named one, and a picture it cannot name cannot be repaired.
    case "step_visual":
    case "step_visual_failed":
      return null;
    default:
      return assertNever(event);
  }
}
