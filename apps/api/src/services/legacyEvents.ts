import { ANSWER_VISUAL_INDEX, type BoardItem, type LessonEvent } from "@aipilot/protocol";

/**
 * Translates a named picture back into the pre-1.3b events, for one release.
 *
 * This file is the only place in the API that still imports `ANSWER_VISUAL_INDEX`, and that is
 * the point: the sentinel survives exactly where backward compatibility is produced, and task
 * 1.9 deletes this file and the `EVENTS_LEGACY` flag together.
 *
 * The mapping must RE-APPLY the sentinel rather than pass the new `stepIndex` through. Every
 * pre-1.3b consumer routed an answer's picture by `stepIndex === ANSWER_VISUAL_INDEX` (see
 * `apps/web/src/lib/classroom/reducer.ts`), so a talk item whose `stepIndex` is the step it sits
 * after would be routed by an old client onto that real step, overwriting its good picture. A
 * compatibility event that a compatible client misreads is worse than no event at all.
 */
function legacyStepIndex(stepIndex: number, origin: BoardItem["origin"]): number {
  return origin === "talk" ? ANSWER_VISUAL_INDEX : stepIndex;
}

/** The `step_visual` twin of a `board_item`, or null when the body is not HTML. */
export function legacyVisualEvent(item: BoardItem): LessonEvent | null {
  // A scene body (1.8a) has no `step_visual` representation at all; silence beats a lie.
  if (item.body.format !== "html") return null;
  return {
    type: "step_visual",
    visual: {
      stepIndex: legacyStepIndex(item.stepIndex, item.origin),
      kind: item.body.kind,
      html: item.body.html,
    },
  };
}

/** The `step_visual_failed` twin of a `board_item_failed`. */
export function legacyFailureEvent(
  stepIndex: number,
  origin: BoardItem["origin"],
  reason: string,
): LessonEvent {
  return { type: "step_visual_failed", stepIndex: legacyStepIndex(stepIndex, origin), reason };
}

/**
 * The new event, followed by its legacy twin when the flag is on.
 *
 * Yielded in this order so a consumer reading both names sees the authoritative event first.
 */
export function withLegacy(event: LessonEvent, emitLegacy: boolean): LessonEvent[] {
  if (!emitLegacy) return [event];
  if (event.type === "board_item") {
    const legacy = legacyVisualEvent(event.item);
    return legacy ? [event, legacy] : [event];
  }
  if (event.type === "board_item_failed") {
    return [event, legacyFailureEvent(event.stepIndex, event.origin, event.reason)];
  }
  return [event];
}
