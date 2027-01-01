import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStt, useTts } from "@/lib/voice";
import { usePlayer } from "./usePlayer";
import {
  TAUGHT,
  makeClassroom,
  makeStt,
  makeTts,
  spokenLine,
  teachingState,
  withState,
} from "./usePlayer.testkit";

vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));

/**
 * Per-sentence narration (task 1.10 commit 3), which the single-sentence fixture in
 * `usePlayer.narration.test.ts` cannot show: with one sentence a sequence is indistinguishable
 * from one utterance, which is exactly why every existing test there passed unchanged.
 *
 * Its own file because that one is already at the 200-line limit — the same split
 * `bridge.audit.test.ts` made in task 1.7.
 *
 * Numbers come from `PACING.primary.en` through `tempo`: 128 wpm wanted of a voice assumed to read
 * 160, so rate 0.8 with nothing clamped, gap 520 ms, think 3000 ms.
 */

const GAP_MS = 520;
const THINK_MS = 3000;

/** Three sentences in one step, and a closing question in another. */
const THREE_SENTENCES = "First we look. Then we see. Finally we know.";
const ASKS = "Here is the idea. What do you think?";

function lessonWhere(narrations: Record<number, string>) {
  return {
    ...TAUGHT,
    steps: TAUGHT.steps.map((step, index) => ({
      ...step,
      narration: narrations[index] ?? step.narration,
    })),
  };
}

function spokenTexts(tts: ReturnType<typeof makeTts>): string[] {
  return vi.mocked(tts.speak).mock.calls.map((call) => call[0]);
}

function optionsOfCall(tts: ReturnType<typeof makeTts>, index: number) {
  return vi.mocked(tts.speak).mock.calls[index]?.[1];
}

/** End the utterance started by the most recent `speak`. */
function endLast(tts: ReturnType<typeof makeTts>): void {
  const calls = vi.mocked(tts.speak).mock.calls;
  act(() => calls[calls.length - 1]?.[1]?.onEnd?.());
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(useStt).mockReturnValue(makeStt({ supported: false }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("usePlayer speaks a step one sentence at a time", () => {
  it("waits the level's gap between sentences and advances only after the last", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: THREE_SENTENCES }),
    });
    renderHook(() => usePlayer(classroom));

    expect(spokenTexts(tts)).toEqual(["First we look."]);
    endLast(tts);
    expect(spokenTexts(tts)).toHaveLength(1);

    act(() => void vi.advanceTimersByTime(GAP_MS));
    expect(spokenTexts(tts)).toEqual(["First we look.", "Then we see."]);
    expect(classroom.next).not.toHaveBeenCalled();

    endLast(tts);
    act(() => void vi.advanceTimersByTime(GAP_MS));
    expect(spokenTexts(tts)).toHaveLength(3);

    // The last sentence ends the step immediately — no trailing gap before advancing.
    endLast(tts);
    expect(classroom.next).toHaveBeenCalledTimes(1);
  });

  it("shows the sentence being spoken, not the whole step", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: THREE_SENTENCES }),
    });
    const { result } = renderHook(() => usePlayer(classroom));

    expect(spokenLine(result.current)).toBe("First we look.");
    endLast(tts);
    act(() => void vi.advanceTimersByTime(GAP_MS));
    expect(spokenLine(result.current)).toBe("Then we see.");
  });

  it("asks for the rate the level and language call for", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    renderHook(() => usePlayer(makeClassroom(teachingState())));

    expect(optionsOfCall(tts, 0)).toMatchObject({ rate: 0.8, prepared: true, lang: "en" });
  });
});

/**
 * Markers reach the player as part of the model's narration, so the end-to-end assertion is the one
 * that matters: the gap obeys them and the synthesiser never hears them.
 */
describe("usePlayer obeys the narration's markers", () => {
  const MARKED = "First we look.[[pause:1200]] Then we [[em:see]] it.";

  it("waits the marked pause instead of the level's gap", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: MARKED }),
    });
    renderHook(() => usePlayer(classroom));

    endLast(tts);
    act(() => void vi.advanceTimersByTime(GAP_MS));
    expect(spokenTexts(tts)).toHaveLength(1);

    act(() => void vi.advanceTimersByTime(1_200 - GAP_MS));
    expect(spokenTexts(tts)).toEqual(["First we look.", "Then we see it."]);
  });

  it("never speaks a marker aloud", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: MARKED }),
    });
    renderHook(() => usePlayer(classroom));

    endLast(tts);
    act(() => void vi.advanceTimersByTime(1_200));
    expect(spokenTexts(tts).join(" ")).not.toMatch(/\[\[|]]/);
  });
});

describe("usePlayer resumes a step where it was left", () => {
  it("continues from the current sentence after a pause, instead of starting again", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const base = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: THREE_SENTENCES }),
    });
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: base } });

    endLast(tts);
    act(() => void vi.advanceTimersByTime(GAP_MS));
    expect(spokenTexts(tts)).toEqual(["First we look.", "Then we see."]);

    rerender({ c: withState(base, { phase: "paused" }) });
    rerender({ c: withState(base, { phase: "teaching" }) });

    // The second sentence again, not the first: nothing the student already heard is replayed.
    expect(spokenTexts(tts)).toEqual(["First we look.", "Then we see.", "Then we see."]);
  });

  it("starts from the beginning when the step itself changes", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const base = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: THREE_SENTENCES, 1: "A new step. With two." }),
    });
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: base } });

    endLast(tts);
    act(() => void vi.advanceTimersByTime(GAP_MS));
    rerender({ c: withState(base, { currentStep: 1 }) });

    expect(spokenTexts(tts).at(-1)).toBe("A new step.");
  });
});

describe("usePlayer holds a pause after a question", () => {
  it("gives the next step the level's think pause before it starts", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const base = withState(makeClassroom(teachingState()), {
      lesson: lessonWhere({ 0: ASKS, 1: "The answer follows." }),
    });
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: base } });

    endLast(tts);
    act(() => void vi.advanceTimersByTime(THINK_MS));
    endLast(tts);
    expect(base.next).toHaveBeenCalledTimes(1);

    rerender({ c: withState(base, { currentStep: 1 }) });
    // Nothing is said yet: the student is still being given time to answer.
    expect(spokenTexts(tts).at(-1)).toBe("What do you think?");

    act(() => void vi.advanceTimersByTime(THINK_MS));
    expect(spokenTexts(tts).at(-1)).toBe("The answer follows.");
  });

  /** Nothing follows the last step, so a pause there would be a silence with no other side. */
  it("owes nothing after the final step's closing question", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const last = TAUGHT.steps.length - 1;
    const base = withState(makeClassroom(teachingState()), {
      currentStep: last,
      lesson: lessonWhere({ [last]: ASKS }),
    });
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: base } });

    endLast(tts);
    act(() => void vi.advanceTimersByTime(THINK_MS));
    endLast(tts);

    // Back to step 0 as a replay: it speaks at once rather than waiting out a think pause.
    rerender({ c: withState(base, { currentStep: 0 }) });
    expect(spokenTexts(tts).at(-1)).toBe("Narration for step 1 goes here.");
  });
});
