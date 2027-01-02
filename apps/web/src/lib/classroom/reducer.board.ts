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

/**
 * Gives up on every step picture still waiting, because the stream that owed them has died.
 *
 * Until this existed, a stream that ended in an error left its slots `pending` forever. That is
 * not a skeleton on screen: `useLessonControls` always supplies an opening for a step, so
 * `BlackboardStage` drew the "Aria is drawing this one" card with its bobbing dots indefinitely,
 * while `usePlayer` went on narrating — neither failure case changes `phase` away from
 * "teaching". The student heard a lesson over a board that was promising a picture nobody was
 * drawing, which is the shape the owner reported. Requirement G5.
 *
 * Only `pending` is touched: a `ready` picture stays shown, and an already `failed` one keeps the
 * `visualId` that lets it be repaired. The answer slot is left alone because it has its own
 * lifecycle and the callers clear it with `answer: null` in the same reduction.
 */
export function abandonPendingVisuals(state: ClassroomState): ClassroomState {
  const visuals = { ...state.visuals };
  let abandoned = false;
  for (const [index, slot] of Object.entries(state.visuals)) {
    // `continue` rather than a filter, so the compiler can see the slot is the pending variant
    // and `slot.visualId` is its own field rather than a union-wide guess.
    if (slot.state !== "pending") continue;
    visuals[Number(index)] = { state: "failed", visualId: slot.visualId };
    abandoned = true;
  }
  return abandoned ? { ...state, visuals } : state;
}
