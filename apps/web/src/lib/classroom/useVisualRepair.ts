"use client";

import { RepairVisualRequestSchema, type BoardItem } from "@aipilot/protocol";
import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject } from "react";
import { streamLessonEvents, type LessonEvent } from "../sse/stream";
import { actions, type ClassroomAction } from "./reducer.actions";
import type { ClassroomState, VisualSlot } from "./types";

const FALLBACK_ERROR = "The picture stopped working.";
const SECOND_CRASH = "The picture stopped working after it was redrawn.";

/** The picture a slot holds, in whatever state; null before the server has minted an id. */
function visualIdOf(slot: VisualSlot): string | null {
  return slot.state === "ready" ? slot.item.visualId : slot.visualId;
}

/**
 * Found by name, not by index. An answer's picture carries the index of the step it sits
 * after, so two slots can share an index and only the id says which one crashed.
 */
function slotFor(state: ClassroomState, visualId: string): VisualSlot | null {
  const answerSlot = state.answer?.visual ?? null;
  if (answerSlot && visualIdOf(answerSlot) === visualId) return answerSlot;
  return Object.values(state.visuals).find((slot) => visualIdOf(slot) === visualId) ?? null;
}

/** A failure is filed against the picture we asked about, so a reply cannot blank another slot. */
function failedFor(item: BoardItem, reason: string): ClassroomAction {
  return actions.boardItemFailed(item.visualId, item.stepIndex, item.origin, reason);
}

function repairedAction(event: LessonEvent, item: BoardItem): ClassroomAction | null {
  switch (event.type) {
    case "board_item":
      return actions.boardItem(event.item);
    case "board_item_failed":
      return failedFor(item, event.reason);
    case "error":
      return failedFor(item, event.message);
    default:
      return null;
  }
}

/** One automatic redraw per picture; a second crash (or a failed redraw) falls back to narration only. */
export function useVisualRepair(
  stateRef: MutableRefObject<ClassroomState>,
  dispatch: Dispatch<ClassroomAction>,
) {
  /* Keyed by picture, not by step: a repair of an answer's picture and a repair of the step it
     sits after are two different requests that used to collapse onto one map entry. */
  const controllers = useRef(new Map<string, AbortController>());

  const abortRepairs = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
  }, []);

  useEffect(() => abortRepairs, [abortRepairs]);

  const repairVisual = useCallback(
    async (visualId: string | null, errorMessage: string): Promise<void> => {
      const { lesson, lessonId } = stateRef.current;
      // A null id means nothing has been drawn yet, so there is nothing to redraw.
      if (!lesson || !lessonId || visualId === null || controllers.current.has(visualId)) return;
      const slot = slotFor(stateRef.current, visualId);
      if (slot?.state !== "ready") return;
      const { item } = slot;
      if (slot.repaired) {
        dispatch(failedFor(item, SECOND_CRASH));
        return;
      }

      const body = RepairVisualRequestSchema.safeParse({
        errorMessage: errorMessage.trim().slice(0, 500) || FALLBACK_ERROR,
        visualId,
        origin: item.origin,
        /**
         * The look this picture is actually in, which after a restyle is not the one the planner
         * chose. The plan is the server's only other source, so without this a crash after a
         * restyle silently comes back in the original style.
         */
        style: item.style,
      });
      // Only `plan` and `talk` have a producer. An origin the server cannot redraw is refused
      // here rather than sent and echoed back as though it had been honoured.
      if (!body.success) return;

      const controller = new AbortController();
      controllers.current.set(visualId, controller);
      /* The step index stays in the path (task 1.9 reshapes the route); `visualId` in the body
         is what the server actually resolves the picture by. */
      const path = `/v1/lessons/${lessonId}/steps/${item.stepIndex}/repair`;
      const isStale = () =>
        controller.signal.aborted || slotFor(stateRef.current, visualId) !== slot;
      try {
        for await (const event of streamLessonEvents({
          path,
          body: body.data,
          signal: controller.signal,
        })) {
          if (isStale()) return;
          const action = repairedAction(event, item);
          if (action) dispatch(action);
        }
      } catch {
        if (!isStale()) dispatch(failedFor(item, FALLBACK_ERROR));
      } finally {
        if (controllers.current.get(visualId) === controller) controllers.current.delete(visualId);
      }
    },
    [stateRef, dispatch],
  );

  return { repairVisual, abortRepairs };
}
