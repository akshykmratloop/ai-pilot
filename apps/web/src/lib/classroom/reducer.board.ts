import type { BoardItem, VisualOrigin } from "@aipilot/protocol";
import type { ClassroomState, VisualSlot } from "./types";

/** Whatever is on this spot already, so a redraw can be told from a first draw. */
function slotAt(state: ClassroomState, origin: VisualOrigin, stepIndex: number): VisualSlot | null {
  if (origin === "talk") return state.answer?.visual ?? null;
  return state.visuals[stepIndex] ?? null;
}

/**
 * A picture arriving under an id that is already on the board is a REDRAW, not a first draw:
 * the server reuses the id for a repair, which is what makes it the same picture. Reading that
 * off the id rather than off a flag on the wire is what keeps a picture that crashes a second
 * time from being repaired forever — `useVisualRepair` refuses a slot already marked.
 */
function readySlot(previous: VisualSlot | null, item: BoardItem): VisualSlot {
  const isRedraw = previous?.state === "ready" && previous.item.visualId === item.visualId;
  return isRedraw ? { state: "ready", item, repaired: true } : { state: "ready", item };
}

/**
 * Files a picture where it belongs. `origin === "talk"` is what now tells an answer's picture
 * from a step's: both carry the index of a real step, so the index alone can no longer say.
 */
function placeVisual(
  state: ClassroomState,
  origin: VisualOrigin,
  stepIndex: number,
  slot: VisualSlot,
): ClassroomState {
  if (origin === "talk") {
    // This visual belongs to the answer
    if (state.answer) return { ...state, answer: { ...state.answer, visual: slot } };
    return state;
  }

  // This visual belongs to a lesson step. It may well arrive before the step does —
  // step 0's picture is drawn while the planner is still writing — so it is kept
  // either way and the board picks it up once there is a step to show it on.
  return { ...state, visuals: { ...state.visuals, [stepIndex]: slot } };
}

/** A drawn picture, filed by the origin and step index it carries itself. */
export function reduceBoardItem(state: ClassroomState, item: BoardItem): ClassroomState {
  const previous = slotAt(state, item.origin, item.stepIndex);
  return placeVisual(state, item.origin, item.stepIndex, readySlot(previous, item));
}

/**
 * A picture that could not be drawn. `origin` is passed in rather than read off an item,
 * because a failure has none — and without it an answer's failure would be filed onto the step
 * it sits after and blank the good picture there.
 */
export function reduceBoardItemFailed(
  state: ClassroomState,
  visualId: string,
  stepIndex: number,
  origin: VisualOrigin,
): ClassroomState {
  return placeVisual(state, origin, stepIndex, { state: "failed", visualId });
}
