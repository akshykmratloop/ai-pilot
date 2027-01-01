import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStt, useTts } from "@/lib/voice";
import { usePlayer } from "./usePlayer";
import {
  TAUGHT,
  makeClassroom,
  makeStt,
  makeTts,
  teachingState,
  withState,
} from "./usePlayer.testkit";

vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));

/**
 * The speaking-speed control (requirement D4, amendment D3/D4).
 *
 * The honest semantics are split, and both halves are asserted here: **every pause rescales at
 * once**, while the **rate is heard from the next sentence**, because Web Speech cannot change an
 * utterance that has already started. Restarting the current sentence would repeat words the
 * student had already heard, which is why the speed is read rather than watched.
 *
 * Numbers come from `PACING.primary.en` through `tempo`: 128 wpm wanted of a voice assumed to read
 * 160, so rate 0.8 and gap 520 at speed 1.0; at 0.85 that is rate 0.68 and gap 612.
 */

const THREE = "First we look. Then we see. Finally we know.";

function lessonWhere(narration: string) {
  return {
    ...TAUGHT,
    steps: TAUGHT.steps.map((step, index) => (index === 0 ? { ...step, narration } : step)),
  };
}

function optionsOf(tts: ReturnType<typeof makeTts>, index: number) {
  return vi.mocked(tts.speak).mock.calls[index]?.[1];
}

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

function playing() {
  const tts = makeTts();
  vi.mocked(useTts).mockReturnValue(tts);
  const classroom = withState(makeClassroom(teachingState()), { lesson: lessonWhere(THREE) });
  const { result } = renderHook(() => usePlayer(classroom));
  return { tts, result };
}

describe("usePlayer speaking speed", () => {
  it("starts at the level's own pace", () => {
    const { tts, result } = playing();
    expect(result.current.speed).toBe(1.0);
    expect(optionsOf(tts, 0)?.rate).toBeCloseTo(0.8, 5);
  });

  it("steps one rung per press and stops at the floor", () => {
    const { result } = playing();
    act(() => result.current.speakSlower());
    expect(result.current.speed).toBe(0.85);
    act(() => result.current.speakSlower());
    expect(result.current.speed).toBe(0.7);
    act(() => result.current.speakSlower());
    expect(result.current.speed).toBe(0.7);
  });

  it("steps back up and stops at the ceiling", () => {
    const { result } = playing();
    act(() => result.current.speakFaster());
    expect(result.current.speed).toBe(1.25);
    act(() => result.current.speakFaster());
    expect(result.current.speed).toBe(1.25);
  });

  /** The sentence being spoken is not interrupted: Web Speech cannot re-rate it, and repeating it would. */
  it("does not restart the sentence being spoken", () => {
    const { tts, result } = playing();
    act(() => result.current.speakSlower());

    expect(vi.mocked(tts.speak).mock.calls).toHaveLength(1);
    expect(tts.cancel).not.toHaveBeenCalled();
  });

  it("asks for the new rate on the next sentence", () => {
    const { tts, result } = playing();
    act(() => result.current.speakSlower());

    endLast(tts);
    act(() => void vi.advanceTimersByTime(1_000));
    // 128 wpm x 0.85 / 160 = 0.68.
    expect(optionsOf(tts, 1)?.rate).toBeCloseTo(0.68, 5);
  });

  /**
   * The other half of D4, and the reason the sequencer asks for each gap when it schedules it: a
   * pause that was planned before the press still lengthens.
   */
  it("lengthens the very next gap, not the one after it", () => {
    const { tts, result } = playing();
    act(() => result.current.speakSlower());
    endLast(tts);

    // 520 / 0.85 = 612, so the old gap has passed and the new one has not.
    act(() => void vi.advanceTimersByTime(520));
    expect(vi.mocked(tts.speak).mock.calls).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(92));
    expect(vi.mocked(tts.speak).mock.calls).toHaveLength(2);
  });

  it("shortens the gap when the student speeds Aria up", () => {
    const { tts, result } = playing();
    act(() => result.current.speakFaster());
    endLast(tts);

    // 520 / 1.25 = 416.
    act(() => void vi.advanceTimersByTime(415));
    expect(vi.mocked(tts.speak).mock.calls).toHaveLength(1);
    act(() => void vi.advanceTimersByTime(1));
    expect(vi.mocked(tts.speak).mock.calls).toHaveLength(2);
  });
});
