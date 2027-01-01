import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pacedWpm, resetVoiceCalibration } from "@/lib/voice/voiceCalibration";
import { CLOCK_TICK_MS, useCaptionTrack } from "./useCaptionTrack";

/**
 * The caption's three tiers (requirement D5).
 *
 * A — the voice reports word boundaries, so the position is exact.
 * B — it does not, so the clock spreads the words over the expected duration.
 * C — nothing is being spoken, so there is no word to point at.
 *
 * The tiers are driven here rather than through `useNarrator`, because what decides them is a
 * sequence of provider callbacks in a particular order, and a test that had to fake a synthesiser
 * to reach tier A would be testing the fake.
 */

/** Words start at characters 0, 6, 12, 15, 19, 27 of these 34 characters. */
const SENTENCE = "Water boils at one hundred degrees";
const WORDS = 6;

beforeEach(() => {
  vi.useFakeTimers();
  resetVoiceCalibration();
});

afterEach(() => {
  vi.useRealTimers();
});

/**
 * `controls` is captured once, which is also the point: it is stable for the component's life, and
 * a test that re-read it every time would hide the day it stopped being.
 */
function track() {
  const { result, rerender } = renderHook(() => useCaptionTrack());
  return { result, rerender, controls: result.current.controls };
}

describe("useCaptionTrack", () => {
  it("starts with nothing said", () => {
    const { result } = track();
    expect(result.current.caption).toEqual({
      sentences: [],
      activeSentence: -1,
      activeWord: null,
      emphasis: [],
      tier: "C",
    });
  });

  it("shows the step's sentences before any of them has begun", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: ["One.", "Two."] }, true));
    expect(result.current.caption.sentences).toEqual(["One.", "Two."]);
    expect(result.current.caption.activeSentence).toBe(-1);
  });

  // ---- tier A: the voice says where it is -------------------------------------------------

  it("takes the word straight from a boundary event and promotes the voice", () => {
    const { result, controls } = track();
    act(() => controls.setVoice("Google UK English Male"));
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    expect(result.current.caption.tier).toBe("B");

    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(19));
    expect(result.current.caption).toMatchObject({
      activeSentence: 0,
      activeWord: 4,
      tier: "A",
    });
  });

  /**
   * Once a voice reports its own position the clock must not argue with it. At 100 ms of a 4 s
   * estimate the clock wants word 0, so a clock that still won would be visible immediately.
   */
  it("stops the clock fighting a voice that reports its own position", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(19));
    act(() => vi.advanceTimersByTime(CLOCK_TICK_MS * 3));
    expect(result.current.caption.activeWord).toBe(4);
  });

  it("remembers which voices report boundaries, per voice", () => {
    const { result, controls } = track();
    act(() => controls.setVoice("reports-them"));
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(6));
    act(() => controls.leave(1));
    act(() => controls.end());

    // The next step with the same voice is tier A from its first sentence, not from its second.
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    expect(result.current.caption.tier).toBe("A");

    // A different voice has still told us nothing.
    act(() => controls.setVoice("says-nothing"));
    expect(result.current.caption.tier).toBe("B");
  });

  // ---- tier B: the clock ------------------------------------------------------------------

  it("walks the words across the expected duration", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    expect(result.current.caption.activeWord).toBe(0);

    // Half the time is half the CHARACTERS (character 17), which is the fourth word.
    act(() => vi.advanceTimersByTime(2_000));
    expect(result.current.caption).toMatchObject({ activeWord: 3, tier: "B" });
  });

  it("never walks past the last word, however long the voice takes", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => vi.advanceTimersByTime(20_000));
    expect(result.current.caption.activeWord).toBe(WORDS - 1);
  });

  it("runs no clock when there is no expected duration", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 0));
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current.caption.activeWord).toBe(0);
  });

  it("re-snaps the voice's pace from what the sentence really took", () => {
    const { controls } = track();
    act(() => controls.setVoice("slow-one"));
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => vi.advanceTimersByTime(6_000));
    act(() => controls.leave(1));
    // Six words in six seconds at rate 1 is 60 wpm, and it is the first thing this voice has said.
    expect(pacedWpm("slow-one")).toBeCloseTo(60, 5);
  });

  /**
   * A reading timer's duration comes from the pacing table, not from a voice. Letting it in would
   * teach a voice that happens to be selected a pace it never had — reachable by muting mid-lesson.
   */
  it("learns nothing from a sentence that was shown rather than spoken", () => {
    const { controls } = track();
    act(() => controls.setVoice("untouched"));
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => vi.advanceTimersByTime(6_000));
    act(() => controls.leave(0));
    expect(pacedWpm("untouched")).toBe(pacedWpm("a-voice-that-has-never-spoken"));
  });

  // ---- tier C: nothing is being said ---------------------------------------------------------

  it("has no word to point at when the step is only shown", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, false));
    expect(result.current.caption.tier).toBe("C");

    act(() => controls.enter(0, SENTENCE, 4_000));
    expect(result.current.caption).toMatchObject({ activeSentence: 0, activeWord: null });

    act(() => vi.advanceTimersByTime(4_000));
    expect(result.current.caption.activeWord).toBeNull();
  });

  it("stays at tier C even for a voice known to report boundaries", () => {
    const { result, controls } = track();
    act(() => controls.setVoice("reports-them"));
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(6));
    act(() => controls.end());

    // Muted now: the voice still reports boundaries, but it is not saying anything.
    act(() => controls.begin({ sentences: [SENTENCE] }, false));
    act(() => controls.setVoice("reports-them"));
    expect(result.current.caption.tier).toBe("C");
  });

  // ---- the end ------------------------------------------------------------------------------

  it("clears the position and the clock when the step ends", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.end());
    expect(result.current.caption).toMatchObject({ activeSentence: -1, activeWord: null });

    // The sentences stay, so the caption does not blank between steps.
    expect(result.current.caption.sentences).toEqual([SENTENCE]);
    act(() => vi.advanceTimersByTime(4_000));
    expect(result.current.caption.activeWord).toBeNull();
  });

  it("ignores a boundary that arrives after the sentence is over", () => {
    const { result, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.leave(1));
    act(() => controls.word(19));
    expect(result.current.caption.activeWord).toBe(0);
  });

  /**
   * The one that bites. `useNarrator` closes over these controls and `usePlayer` restarts the
   * narration whenever that closure's identity changes — so a control that changed when the caption
   * changed would cancel and restart the narration on every single word, forever. It is asserted
   * here, where it is one line, rather than left to be found as an out-of-memory in another suite.
   */
  it("keeps one control object however much the caption moves", () => {
    const { result, rerender, controls } = track();
    act(() => controls.begin({ sentences: [SENTENCE] }, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => vi.advanceTimersByTime(2_000));
    act(() => controls.word(19));
    rerender();

    expect(result.current.controls).toBe(controls);
    expect(result.current.caption.activeWord).toBe(4);
  });
});
