import { randomUUID } from "node:crypto";
import {
  strings,
  type BoardItem,
  type LessonEvent,
  type LessonSnapshot,
  type StoredLesson,
} from "@aipilot/protocol";
import type { LessonStore } from "./lessonStore";

/**
 * A stored class, replayed as the EVENTS a fresh subscriber would have seen (K8, task 1.12).
 *
 * That choice is why resuming needs almost no client code: the reducer already knows how to build
 * a classroom from `plan_started` → `plan_step`* → `plan` → `board_item`*, so a replay reuses the
 * live path instead of adding a second rehydrate path beside it. A second path is how a resumed
 * class drifts from a fresh one in ways nobody notices until a student is looking at it.
 *
 * It lives beside the store rather than on it because `lessonStore.ts` already owns the record and
 * its rules, and this is a view of that record for one route.
 */

/**
 * The pictures, and an honest answer for the steps that have none.
 *
 * A step with no stored item gets `board_item_failed` rather than nothing, for two reasons. It is
 * the truth for a picture the reload itself aborted mid-generation, and it is defence in depth: a
 * step with no event at all would show a skeleton that spins for ever, which is exactly the shape
 * of the defect this task was nearly shipped with.
 *
 * Answer pictures are stored but deliberately NOT replayed — `placeVisual` discards a talk item
 * when `state.answer` is null, and an answer's picture without its answer means nothing. They are
 * stored because a repair and a restyle both have to find them by id.
 */
function replayItems(
  items: readonly BoardItem[],
  stepCount: number,
  reason: string,
): LessonEvent[] {
  const drawn = items
    .filter((item) => item.origin !== "talk")
    .sort((a, b) => a.stepIndex - b.stepIndex);
  const events: LessonEvent[] = drawn.map((item) => ({ type: "board_item", item }));
  for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
    if (drawn.some((item) => item.stepIndex === stepIndex)) continue;
    events.push({
      type: "board_item_failed",
      // Minted, because there is no failed picture to name: this event is synthesised from the
      // ABSENCE of one, and the schema requires a uuid.
      visualId: randomUUID(),
      stepIndex,
      origin: "plan",
      reason,
    });
  }
  return events;
}

function replayEvents(lessonId: string, lesson: StoredLesson): LessonEvent[] {
  const { plan, lang } = lesson;
  return [
    {
      type: "plan_started",
      lessonId,
      topic: plan.topic,
      level: lesson.level,
      lang,
      style: lesson.style,
    },
    ...plan.steps.map((step) => ({ type: "plan_step" as const, step })),
    { type: "plan", plan },
    ...replayItems(lesson.items, plan.steps.length, strings(lang).api.visualFailed),
  ];
}

/**
 * Throws `LessonNotFoundError` for a lesson that is gone — and for one whose plan has not arrived.
 *
 * It calls `get()` for that reason: a class with no plan yet has nothing to resume, and the route
 * should answer it with the same 404 every other read produces rather than with a second notion of
 * "missing" that this module would have to describe for itself.
 *
 * No `done` event: `done` means the stream is over, and a replay's stream is over when the
 * response body ends.
 */
export function lessonSnapshot(store: LessonStore, lessonId: string): LessonSnapshot {
  const lesson = store.get(lessonId);
  return { events: replayEvents(lessonId, lesson), history: lesson.history };
}
