import type { ClassroomState } from "@/lib/classroom/types";
import type { Caption } from "./useCaptionTrack";

/**
 * Which narration sentence the board should act on, or -1 for none.
 *
 * Its own module rather than a helper inside `StageArea.tsx`, for two reasons. The rule is
 * load-bearing and invisible from the board's side — the board cannot tell a step's sentence 2 from
 * an answer's sentence 2, because `useCaptionTrack` is ONE track for both — so it needs cases of its
 * own, provable without rendering the screen. And a non-component export in a component file is a
 * react-doctor warning this repo keeps at zero.
 *
 * `answering` is the phase that matters: without the test, raising a hand would re-fire the step's
 * `@s0`.. verbs while Aria replied, the board replaying itself under an answer that has nothing to
 * do with it. `paused` and `finished` return -1 for the same reason — nothing is being said, and a
 * cue means "this sentence has begun".
 */
export function cueSentenceFor(state: ClassroomState, caption: Caption | null): number {
  if (state.phase !== "teaching") return -1;
  return caption?.activeSentence ?? -1;
}
