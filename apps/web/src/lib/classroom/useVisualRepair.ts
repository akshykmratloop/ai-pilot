"use client";

import { ANSWER_VISUAL_INDEX, RepairVisualRequestSchema } from "@aipilot/protocol";
import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject } from "react";
import { streamLessonEvents, type LessonEvent } from "../sse/stream";
import { actions, type ClassroomAction } from "./reducer.actions";
import type { ClassroomState, VisualSlot } from "./types";

const FALLBACK_ERROR = "The picture stopped working.";

function slotFor(state: ClassroomState, stepIndex: number): VisualSlot | null {
  if (stepIndex === ANSWER_VISUAL_INDEX) return state.answer?.visual ?? null;
  return state.visuals[stepIndex] ?? null;
}

function repairedAction(event: LessonEvent, stepIndex: number): ClassroomAction | null {
  switch (event.type) {
    case "step_visual":
      return actions.stepVisual(stepIndex, {
        state: "ready",
        visual: event.visual,
        repaired: true,
      });
    case "step_visual_failed":
    case "error":
      return actions.stepVisual(stepIndex, { state: "failed" });
    default:
      return null;
  }
}

/** One automatic redraw per picture; a second crash (or a failed redraw) falls back to narration only. */
export function useVisualRepair(
  stateRef: MutableRefObject<ClassroomState>,
  dispatch: Dispatch<ClassroomAction>,
) {
  const controllers = useRef(new Map<number, AbortController>());

  const abortRepairs = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
  }, []);

  useEffect(() => abortRepairs, [abortRepairs]);

  const repairVisual = useCallback(
    async (stepIndex: number, errorMessage: string): Promise<void> => {
      const { lesson, lessonId } = stateRef.current;
      const slot = slotFor(stateRef.current, stepIndex);
      if (!lesson || !lessonId || slot?.state !== "ready" || controllers.current.has(stepIndex))
        return;
      if (slot.repaired) {
        dispatch(actions.stepVisual(stepIndex, { state: "failed" }));
        return;
      }

      const body = RepairVisualRequestSchema.safeParse({
        errorMessage: errorMessage.trim().slice(0, 500) || FALLBACK_ERROR,
      });
      if (!body.success) return;

      const controller = new AbortController();
      controllers.current.set(stepIndex, controller);
      const path = `/v1/lessons/${lessonId}/steps/${stepIndex}/repair`;
      const isStale = () =>
        controller.signal.aborted || slotFor(stateRef.current, stepIndex) !== slot;
      try {
        for await (const event of streamLessonEvents({
          path,
          body: body.data,
          signal: controller.signal,
        })) {
          if (isStale()) return;
          const action = repairedAction(event, stepIndex);
          if (action) dispatch(action);
        }
      } catch {
        if (!isStale()) dispatch(actions.stepVisual(stepIndex, { state: "failed" }));
      } finally {
        if (controllers.current.get(stepIndex) === controller)
          controllers.current.delete(stepIndex);
      }
    },
    [stateRef, dispatch],
  );

  return { repairVisual, abortRepairs };
}
