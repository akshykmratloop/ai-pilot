import { VoiceError } from "@/lib/voice/types";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStt, useTts } from "@/lib/voice";
import { readingTimeMs } from "./playerTiming";
import { usePlayer } from "./usePlayer";
import {
  LESSON,
  PENDING,
  RESOLVED,
  TAUGHT,
  makeClassroom,
  makeStt,
  makeTts,
  partialState,
  spokenLine,
  teachingState,
  withState,
} from "./usePlayer.testkit";

vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));

const STEP_ONE = LESSON.steps[0]?.narration ?? "";
const STEP_TWO = LESSON.steps[1]?.narration ?? "";

function speakOptions(tts: ReturnType<typeof makeTts>) {
  return vi.mocked(tts.speak).mock.calls[0]?.[1];
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(useStt).mockReturnValue(makeStt({ supported: false }));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("usePlayer - step narration", () => {
  it("speaks the step as soon as it has the words, then moves on when speech ends", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));

    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.speak).toHaveBeenCalledWith(STEP_ONE, expect.any(Object));
    expect(spokenLine(result.current)).toBe(STEP_ONE);
    expect(result.current.mood).toBe("speaking");

    act(() => speakOptions(tts)?.onEnd?.());
    expect(classroom.next).toHaveBeenCalledTimes(1);
    expect(spokenLine(result.current)).toBeNull();
  });

  // The old build held the narration for up to 10 s waiting for the picture, which is the
  // silence the owner heard. The board writes the step's title in chalk instead.
  it("does not wait for a pending picture before teaching", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState({ 0: PENDING }));
    const { result } = renderHook(() => usePlayer(classroom));

    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.speak).toHaveBeenCalledWith(STEP_ONE, expect.any(Object));
    expect(result.current.mood).toBe("speaking");
  });

  it("does not restart narration when another step's picture arrives", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: classroom } });

    rerender({ c: withState(classroom, { visuals: { 0: RESOLVED, 1: PENDING } }) });
    rerender({ c: withState(classroom, { visuals: { 0: RESOLVED, 1: RESOLVED } }) });

    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.cancel).not.toHaveBeenCalled();
  });

  // Step 0 is taught while the planner is still writing, so step 1's words turn up mid-class.
  // The reducer moves `currentStep`; the player must hear that and teach the new step.
  it("teaches the next step as soon as the plan delivers it", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(partialState());
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: classroom } });

    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.speak).toHaveBeenCalledWith(STEP_ONE, expect.any(Object));

    rerender({ c: withState(classroom, { lesson: TAUGHT, planComplete: true, currentStep: 1 }) });
    expect(tts.speak).toHaveBeenCalledTimes(2);
    expect(tts.speak).toHaveBeenLastCalledWith(STEP_TWO, expect.any(Object));
  });

  it("shows the text for reading time when speech is unsupported", () => {
    const tts = makeTts({ supported: false });
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));

    expect(tts.speak).not.toHaveBeenCalled();
    expect(spokenLine(result.current)).toBe(STEP_ONE);
    act(() => void vi.advanceTimersByTime(readingTimeMs(STEP_ONE, "primary", "en")));
    expect(classroom.next).toHaveBeenCalledTimes(1);
  });

  /**
   * The other half of the no-voice banner: when the browser has no voice for this language the
   * player must not call `speak` at all. A missing voice leaves `utterance.voice` null, so the
   * engine either says nothing or reads Devanagari through an English voice, and in neither case
   * is `onEnd` dependable — the lesson would sit on step 0 forever.
   */
  it("reads on screen instead of speaking when there is no voice for the language", () => {
    const tts = makeTts({ voiceMissing: true });
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));

    expect(tts.speak).not.toHaveBeenCalled();
    expect(result.current.voiceMissing).toBe(true);
    expect(spokenLine(result.current)).toBe(STEP_ONE);
    act(() => void vi.advanceTimersByTime(readingTimeMs(STEP_ONE, "primary", "en")));
    expect(classroom.next).toHaveBeenCalledTimes(1);
  });

  it("switches to silent reading when muted mid-sentence", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));
    expect(tts.speak).toHaveBeenCalledTimes(1);

    act(() => result.current.toggleMute());
    expect(tts.cancel).toHaveBeenCalled();
    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(spokenLine(result.current)).toBe(STEP_ONE);

    act(() => void vi.advanceTimersByTime(readingTimeMs(STEP_ONE, "primary", "en")));
    expect(classroom.next).toHaveBeenCalledTimes(1);
  });

  it("falls back to reading time when speech fails", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    renderHook(() => usePlayer(classroom));

    act(() => speakOptions(tts)?.onError?.(new VoiceError("unknown", "synthesis failed")));
    expect(classroom.next).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(readingTimeMs(STEP_ONE, "primary", "en")));
    expect(classroom.next).toHaveBeenCalledTimes(1);
  });

  it("stops speaking when paused and never advances afterwards", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: classroom } });
    const staleOptions = speakOptions(tts);

    const paused = withState(classroom, { phase: "paused" });
    rerender({ c: paused });
    expect(tts.cancel).toHaveBeenCalled();

    act(() => staleOptions?.onEnd?.());
    expect(paused.next).not.toHaveBeenCalled();
  });

  it("cancels speech on unmount", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const { unmount } = renderHook(() => usePlayer(makeClassroom(teachingState())));
    unmount();
    expect(tts.cancel).toHaveBeenCalled();
  });

  /**
   * Restarting narration is expensive — it cancels the utterance and says the sentence again — so
   * the effect watches the WORDS, never the identity of the objects a caller hands it. The test
   * above builds its classroom inside the render callback, so every render produces a new `next`;
   * while that identity was a dependency, each restart updated the caption, which rendered, which
   * restarted it again. This pins the rule rather than leaving it to be rediscovered as a hang.
   */
  it("does not restart narration when the caller rebuilds the classroom each render", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const { rerender } = renderHook(() => usePlayer(makeClassroom(teachingState())));

    rerender();
    rerender();
    expect(tts.speak).toHaveBeenCalledTimes(1);
    expect(tts.cancel).not.toHaveBeenCalled();
  });
});

describe("usePlayer - answers", () => {
  const answering = (visual: typeof PENDING | null = null) =>
    makeClassroom({
      ...teachingState(),
      phase: "answering",
      answer: { narration: "Because of light.", caption: "Light", insertAfterStep: null, visual },
    });

  it("speaks the answer, then hands control back", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = answering();
    renderHook(() => usePlayer(classroom));

    expect(tts.speak).toHaveBeenCalledWith("Because of light.", expect.any(Object));
    act(() => speakOptions(tts)?.onEnd?.());
    expect(classroom.finishAnswer).toHaveBeenCalledTimes(1);
    expect(classroom.next).not.toHaveBeenCalled();
  });

  it("keeps speaking when the answer's picture arrives mid-sentence", () => {
    const tts = makeTts();
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = answering(PENDING);
    const { rerender } = renderHook(({ c }) => usePlayer(c), { initialProps: { c: classroom } });
    const answer = classroom.state.answer;
    if (!answer) throw new Error("expected an answer");
    rerender({ c: withState(classroom, { answer: { ...answer, visual: RESOLVED } }) });
    expect(tts.speak).toHaveBeenCalledTimes(1);
  });

  it("looks like thinking until the answer arrives", () => {
    vi.mocked(useTts).mockReturnValue(makeTts());
    const classroom = makeClassroom({ ...teachingState(), phase: "answering" });
    const { result } = renderHook(() => usePlayer(classroom));
    expect(result.current.mood).toBe("thinking");
  });
});
