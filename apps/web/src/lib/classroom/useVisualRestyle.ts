"use client";

import { RestyleVisualRequestSchema, type BoardItem, type StyleId } from "@aipilot/protocol";
import { useCallback, useEffect, useRef, useState, type Dispatch } from "react";
import type { MutableRefObject } from "react";
import { streamLessonEvents, type LessonEvent } from "../sse/stream";
import { actions, type ClassroomAction } from "./reducer.actions";
import type { ClassroomState, VisualSlot } from "./types";

/** The picture a slot holds, in whatever state; null before the server has minted an id. */
function visualIdOf(slot: VisualSlot): string | null {
  return slot.state === "ready" ? slot.item.visualId : slot.visualId;
}

/** Found by name, exactly as a repair finds it — two slots can share a step index. */
function slotFor(state: ClassroomState, visualId: string): VisualSlot | null {
  const answerSlot = state.answer?.visual ?? null;
  if (answerSlot && visualIdOf(answerSlot) === visualId) return answerSlot;
  return Object.values(state.visuals).find((slot) => visualIdOf(slot) === visualId) ?? null;
}

/**
 * Draw the picture on screen again in another style (E4's click path).
 *
 * Its own hook beside `useVisualRepair` rather than another branch inside it, because the two
 * behave differently in the one way that matters: a repair answers a crash, so it may replace a
 * broken picture with a fallback card, while a restyle answers a click on a picture that is
 * working — and must never destroy it.
 *
 * So nothing is dispatched into the slot until a new picture actually arrives:
 * - the old picture stays on screen for the whole restyle, with no pending slot and no skeleton;
 * - on failure the old picture STAYS and the caller shows a transient notice;
 * - `board_item_failed` is never dispatched, because the server files a failure against the new
 *   id and the slot still holds the old one — filing it would blank a picture that still works.
 */
export function useVisualRestyle(
  stateRef: MutableRefObject<ClassroomState>,
  dispatch: Dispatch<ClassroomAction>,
) {
  const controllers = useRef(new Map<string, AbortController>());
  /** Which picture is being restyled, so the control can show busy without touching the board. */
  const [restyling, setRestyling] = useState<string | null>(null);
  /** Set when a restyle failed, cleared by the next attempt. The board is not told. */
  const [failed, setFailed] = useState(false);

  const abortRestyles = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    setRestyling(null);
  }, []);

  useEffect(() => abortRestyles, [abortRestyles]);

  const restyleVisual = useCallback(
    async (item: BoardItem | null, style: StyleId): Promise<void> => {
      const { lessonId } = stateRef.current;
      if (!lessonId || !item || controllers.current.has(item.visualId)) return;
      const slot = slotFor(stateRef.current, item.visualId);
      // Only a picture that is actually on screen can be restyled. A pending slot has nothing to
      // redraw yet and a second generation would race the first; a failed slot has no style to
      // change and the repair path, not this one, is what that state offers.
      if (slot?.state !== "ready") return;

      const body = RestyleVisualRequestSchema.safeParse({
        visualId: item.visualId,
        style,
        /**
         * The SOURCE origin, so the new picture lands in the slot the old one occupies. An
         * answer's picture lives at `answer.visual`, reachable only through `origin: "talk"`.
         */
        origin: item.origin,
      });
      if (!body.success) return;

      const controller = new AbortController();
      controllers.current.set(item.visualId, controller);
      setRestyling(item.visualId);
      setFailed(false);
      const path = `/v1/lessons/${lessonId}/steps/${item.stepIndex}/restyle`;
      /* The same slot-identity check a repair uses, and it still holds with a freshly minted id:
         it compares against the slot captured BEFORE dispatch, not against the incoming item. */
      const isStale = () =>
        controller.signal.aborted || slotFor(stateRef.current, item.visualId) !== slot;
      try {
        for await (const event of streamLessonEvents({
          path,
          body: body.data,
          signal: controller.signal,
        })) {
          if (isStale()) return;
          // `board_item` only. A failure, an error or a dropped stream all leave the picture
          // that is on screen exactly where it is.
          if (event.type === "board_item") dispatch(actions.boardItem(event.item));
          else if (isFailure(event)) setFailed(true);
        }
      } catch {
        if (!isStale()) setFailed(true);
      } finally {
        if (controllers.current.get(item.visualId) === controller) {
          controllers.current.delete(item.visualId);
        }
        setRestyling((current) => (current === item.visualId ? null : current));
      }
    },
    [stateRef, dispatch],
  );

  return { restyleVisual, abortRestyles, restyling, restyleFailed: failed };
}

/** A restyle that did not produce a picture, however the server said so. */
function isFailure(event: LessonEvent): boolean {
  return event.type === "board_item_failed" || event.type === "error";
}
