import type { LessonEvent, RepairVisualRequest } from "@aipilot/protocol";
import type { LessonDeps } from "./lessonService";
import { redrawVisualEvents } from "./teacher/redraw";

/**
 * Streams a regenerated visual for a step, with a runtime error hint.
 *
 * A thin wrapper since the restyle route arrived: the shell, the step reconstruction and the
 * failure reporting all live in `teacher/redraw.ts`, and a repair is that shell with the crash
 * message passed through and the id reused.
 */
export async function* repairVisualEvents(
  deps: LessonDeps,
  lessonId: string,
  stepIndex: number,
  request: RepairVisualRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  yield* redrawVisualEvents(
    deps,
    lessonId,
    stepIndex,
    {
      /**
       * REUSED, never minted. That is what makes a repair the same picture rather than a new
       * one, and it is what lets the client replace in place instead of appending.
       */
      visualId: request.visualId,
      /** The same id: a repair redraws the picture it is emitted as. */
      sourceVisualId: request.visualId,
      origin: request.origin,
      /**
       * Normally absent, and then the stored step's own style is kept. The client sends it only
       * when the picture on screen was restyled, because that look lives on the item and not in
       * the plan — without it a crash after a restyle comes back in the planner's original style.
       */
      style: request.style,
      runtimeError: request.errorMessage,
    },
    signal,
  );
}
