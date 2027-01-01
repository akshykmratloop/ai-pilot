import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetVoiceCalibration } from "@/lib/voice/voiceCalibration";
import { useCaptionTrack } from "./useCaptionTrack";

/**
 * What the narration's markers do once they reach the caption (requirements D5, D6).
 *
 * Its own file because `useCaptionTrack.test.ts` is at the 200-line limit — the same split
 * `usePlayer.sequence.test.ts` made. The tiers live there; what a marker does lives here.
 *
 * A cue has **no board consumer until task 1.8a**, so what is asserted is the firing point and,
 * above all, that it never fires at a guessed position.
 */

/** Words start at characters 0, 6, 12, 15, 19, 27 of these 34 characters. */
const SENTENCE = "Water boils at one hundred degrees";

beforeEach(() => {
  vi.useFakeTimers();
  resetVoiceCalibration();
});

afterEach(() => {
  vi.useRealTimers();
});

function track() {
  const { result } = renderHook(() => useCaptionTrack());
  return { result, controls: result.current.controls };
}

describe("useCaptionTrack markers", () => {
  it("carries each sentence's stressed words into the caption", () => {
    const { result, controls } = track();
    act(() =>
      controls.begin({ sentences: ["One two.", "Three four."], emphasis: [[1], [0]] }, true),
    );
    act(() => controls.enter(0, "One two.", 4_000));
    expect(result.current.caption.emphasis).toEqual([1]);

    act(() => controls.enter(1, "Three four.", 4_000));
    expect(result.current.caption.emphasis).toEqual([0]);
  });

  it("fires a cue when a boundary reaches its word, once", () => {
    const fired: string[] = [];
    const { controls } = track();
    const cues = [{ name: "zoom_leaf", sentence: 0, word: 4 }];
    act(() =>
      controls.begin({ sentences: [SENTENCE], cues, onCue: (c) => fired.push(c.name) }, true),
    );
    act(() => controls.enter(0, SENTENCE, 4_000));

    act(() => controls.word(12));
    expect(fired).toEqual([]);
    act(() => controls.word(19));
    act(() => controls.word(27));
    expect(fired).toEqual(["zoom_leaf"]);
  });

  /** Tier B has no boundaries, so the clock is the only word signal this voice will ever give. */
  it("fires a cue from the clock when the voice reports nothing", () => {
    const fired: number[] = [];
    const { controls } = track();
    const cues = [{ name: "zoom_leaf", sentence: 0, word: 3 }];
    act(() =>
      controls.begin({ sentences: [SENTENCE], cues, onCue: (c) => fired.push(c.word) }, true),
    );
    act(() => controls.enter(0, SENTENCE, 4_000));

    act(() => vi.advanceTimersByTime(1_000));
    expect(fired).toEqual([]);
    act(() => vi.advanceTimersByTime(1_000));
    expect(fired).toEqual([3]);
  });

  /**
   * An estimate is a guessed position, and D3 forbids firing at one. Once this voice has reported a
   * word of its own, the clock must not fire anything — including a cue the estimate has run past.
   */
  it("never fires a cue from the clock once the voice reports its own position", () => {
    const fired: string[] = [];
    const { controls } = track();
    const cues = [{ name: "late", sentence: 0, word: 5 }];
    act(() =>
      controls.begin({ sentences: [SENTENCE], cues, onCue: (c) => fired.push(c.name) }, true),
    );
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(0));

    act(() => vi.advanceTimersByTime(8_000));
    expect(fired).toEqual([]);
  });

  it("forgets fired cues when a new step begins", () => {
    const fired: string[] = [];
    const { controls } = track();
    const cues = [{ name: "zoom_leaf", sentence: 0, word: 0 }];
    const script = {
      sentences: [SENTENCE],
      cues,
      onCue: (c: { name: string }) => fired.push(c.name),
    };
    act(() => controls.begin(script, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(0));

    act(() => controls.begin(script, true));
    act(() => controls.enter(0, SENTENCE, 4_000));
    act(() => controls.word(0));
    expect(fired).toEqual(["zoom_leaf", "zoom_leaf"]);
  });
});
