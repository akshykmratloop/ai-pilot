import { describe, expect, it } from "vitest";
import { initialClassroomState } from "@/lib/classroom/reducer";
import type { ClassroomPhase, ClassroomState } from "@/lib/classroom/types";
import { cueSentenceFor } from "./cueSentence";
import type { Caption } from "./useCaptionTrack";

/**
 * Which sentence the board is told about, proved without rendering the screen.
 *
 * It needs its own cases because the rule is invisible from the board's side: the board cannot tell
 * a step's sentence 2 from an answer's sentence 2, and `useCaptionTrack` is one track for both.
 */

function stateIn(phase: ClassroomPhase): ClassroomState {
  return { ...initialClassroomState(), phase };
}

function caption(activeSentence: number): Caption {
  return {
    sentences: ["one", "two", "three"],
    activeSentence,
    activeWord: null,
    emphasis: [],
    tier: "C",
  };
}

describe("cueSentenceFor", () => {
  it("passes the sentence through while the step is being taught", () => {
    expect(cueSentenceFor(stateIn("teaching"), caption(2))).toBe(2);
    expect(cueSentenceFor(stateIn("teaching"), caption(0))).toBe(0);
  });

  it("passes -1 through when nothing is being said yet", () => {
    expect(cueSentenceFor(stateIn("teaching"), caption(-1))).toBe(-1);
    expect(cueSentenceFor(stateIn("teaching"), null)).toBe(-1);
  });

  it.each<ClassroomPhase>(["answering", "paused", "planning", "finished", "error", "idle"])(
    "fires nothing in the %s phase",
    (phase) => {
      // `answering` is the one that matters: an answer's sentences advance the same caption track,
      // so without this the step's `@s0`.. verbs would replay under a reply to a raised hand.
      expect(cueSentenceFor(stateIn(phase), caption(2))).toBe(-1);
    },
  );
});
