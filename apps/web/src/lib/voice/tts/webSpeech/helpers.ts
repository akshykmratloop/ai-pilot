/**
 * Helper utilities for Web Speech TTS provider.
 */

import type { SpeechHandle } from "../../types";

export function createSpeechHandle(finished: Promise<void>, onCancel: () => void): SpeechHandle {
  let paused = false;
  let cancelled = false;

  return {
    finished,
    cancel(): void {
      if (!cancelled) {
        cancelled = true;
        onCancel();
      }
    },
    pause(): void {
      if (typeof window !== "undefined" && "speechSynthesis" in window && !paused) {
        window.speechSynthesis.pause();
        paused = true;
      }
    },
    resume(): void {
      if (typeof window !== "undefined" && "speechSynthesis" in window && paused) {
        window.speechSynthesis.resume();
        paused = false;
      }
    },
  };
}
