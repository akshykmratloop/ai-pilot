import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStt, useTts } from "@/lib/voice";
import { VoiceError } from "@/lib/voice/types";
import { usePlayer } from "./usePlayer";
import { makeClassroom, makeStt, makeTts, teachingState } from "./usePlayer.testkit";

vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));

beforeEach(() => {
  vi.mocked(useTts).mockReturnValue(makeTts({ supported: false }));
  vi.mocked(useStt).mockReturnValue(makeStt());
});

describe("usePlayer - play, mute and questions", () => {
  it.each([
    ["teaching", "pause"],
    ["paused", "resume"],
  ] as const)("togglePlay while %s calls %s", (phase, action) => {
    const classroom = makeClassroom({ ...teachingState(), phase });
    const { result } = renderHook(() => usePlayer(classroom));
    act(() => result.current.togglePlay());
    expect(classroom[action]).toHaveBeenCalledTimes(1);
  });

  it("togglePlay after the lesson replays from the first step", () => {
    const classroom = makeClassroom({ ...teachingState(), phase: "finished" });
    const { result } = renderHook(() => usePlayer(classroom));
    act(() => result.current.togglePlay());
    expect(classroom.goToStep).toHaveBeenCalledWith(0);
  });

  it("toggleMute flips the muted flag", () => {
    const { result } = renderHook(() => usePlayer(makeClassroom()));
    expect(result.current.isMuted).toBe(false);
    act(() => result.current.toggleMute());
    expect(result.current.isMuted).toBe(true);
  });

  it("sendQuestion and explainDeeper ask the teacher", () => {
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));
    act(() => result.current.sendQuestion("Why is the sky blue?"));
    expect(classroom.askQuestion).toHaveBeenCalledWith("Why is the sky blue?");
    act(() => result.current.explainDeeper());
    expect(classroom.askQuestion).toHaveBeenLastCalledWith(expect.any(String), { deeper: true });
  });
});

describe("usePlayer - raise hand", () => {
  it("pauses the lesson, listens, and asks what it heard", () => {
    const stt = makeStt();
    const tts = makeTts();
    vi.mocked(useStt).mockReturnValue(stt);
    vi.mocked(useTts).mockReturnValue(tts);
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));

    act(() => result.current.raiseHand());
    expect(tts.cancel).toHaveBeenCalled();
    expect(classroom.pause).toHaveBeenCalledTimes(1);
    expect(stt.start).toHaveBeenCalledTimes(1);

    vi.mocked(stt.start).mock.calls[0]?.[0]("What is a leaf?");
    expect(classroom.askQuestion).toHaveBeenCalledWith("What is a leaf?");
  });

  it("stops listening when the hand is lowered", () => {
    const stt = makeStt({ listening: true });
    vi.mocked(useStt).mockReturnValue(stt);
    const { result } = renderHook(() => usePlayer(makeClassroom(teachingState())));

    expect(result.current.mood).toBe("listening");
    act(() => result.current.raiseHand());
    expect(stt.stop).toHaveBeenCalledTimes(1);
    expect(stt.start).not.toHaveBeenCalled();
  });

  it("does nothing when the browser cannot listen", () => {
    vi.mocked(useStt).mockReturnValue(makeStt({ supported: false }));
    const classroom = makeClassroom(teachingState());
    const { result } = renderHook(() => usePlayer(classroom));

    act(() => result.current.raiseHand());
    expect(classroom.pause).not.toHaveBeenCalled();
    expect(result.current.canListen).toBe(false);
  });

  it("explains a blocked microphone in plain words", () => {
    vi.mocked(useStt).mockReturnValue(makeStt({ error: new VoiceError("not_allowed", "denied") }));
    const { result } = renderHook(() => usePlayer(makeClassroom(teachingState())));
    expect(result.current.micError).toMatch(/blocked/i);
  });
});
