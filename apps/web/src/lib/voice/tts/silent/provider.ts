/**
 * Silent TTS provider: timer-based "reader" for when real TTS is unavailable.
 * Resolves after estimated reading duration so lessons auto-advance with captions only.
 */

import type { SpeakOptions, SpeechHandle, TtsProvider } from "../../types";
import { cleanForSpeech } from "../../speechClean";

const WORDS_PER_SECOND = 2.6;
const MIN_DURATION_MS = 1200;

export class SilentTtsProvider implements TtsProvider {
  readonly name = "silent";

  isSupported(): boolean {
    return true;
  }

  speak(text: string, options?: SpeakOptions): SpeechHandle {
    const cleanText = cleanForSpeech(text);
    const wordCount = cleanText.split(/\s+/).filter((w) => w.length > 0).length;
    const rate = Math.max(0.5, Math.min(options?.rate ?? 1, 1.5));

    // Estimate duration: words / (words_per_sec * rate), minimum 1.2s
    const durationMs = Math.max(MIN_DURATION_MS, (wordCount / WORDS_PER_SECOND / rate) * 1000);

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let finishResolver: () => void = () => {};

    const finished = new Promise<void>((resolve) => {
      finishResolver = () => resolve();
      options?.onStart?.();
      timeoutId = setTimeout(() => {
        options?.onEnd?.();
        finishResolver();
      }, durationMs);
    });

    return {
      finished,
      cancel(): void {
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
          finishResolver();
        }
      },
      pause(): void {
        // No-op for silent provider
      },
      resume(): void {
        // No-op for silent provider
      },
    };
  }

  cancelAll(): void {
    // No-op
  }
}
