import { randomUUID } from "node:crypto";
import type { LessonEvent, RestyleVisualRequest } from "@aipilot/protocol";
import type { LessonDeps } from "./lessonService";
import { redrawVisualEvents } from "./teacher/redraw";

/**
 * Streams the same step drawn again in a style the student chose (E4's click path).
 *
 * The sibling of `repairVisualEvents`: the same shell in `teacher/redraw.ts`, with no crash hint
 * and with the style overridden. The two differences that matter are both here.
 */
export async function* restyleVisualEvents(
  deps: LessonDeps,
  lessonId: string,
  stepIndex: number,
  request: RestyleVisualRequest,
  signal: AbortSignal,
): AsyncGenerator<LessonEvent> {
  yield* redrawVisualEvents(
    deps,
    lessonId,
    stepIndex,
    {
      /**
       * A FRESH id, where a repair reuses the one it was given.
       *
       * Reusing it would land on the same slot and set `repaired: true`
       * (`reducer.board.ts:16-19`), spending the one automatic redraw a picture gets on a change
       * the student asked for. A later real crash would then get no repair and no fallback card.
       * The request's `visualId` is still read — it is how the client names the picture it means
       * — but it is not what the answer is emitted under.
       */
      visualId: randomUUID(),
      /**
       * The picture being restyled FROM. It is the request's own id — the one the client named —
       * and it is how the redraw reaches the technique the student is looking at rather than
       * inventing one, now that board items are stored.
       */
      sourceVisualId: request.visualId,
      /**
       * The SOURCE origin, echoed back unchanged, not a `"restyle"` origin of its own. The
       * emitted item has to land in the slot the old picture occupied, and for an answer's
       * picture that slot is `answer.visual` — reached only through `origin: "talk"`. Emitting
       * anything else would drop a restyled answer onto the hidden step picture instead.
       */
      origin: request.origin,
      style: request.style,
    },
    signal,
  );
}
