/**
 * Silent TTS provider: timer-based "reader" for when real TTS is unavailable.
 * Resolves after estimated reading duration so lessons auto-advance with captions only.
 */

import type { SpeakOptions, SpeechHandle, TtsProvider } from "../../types";
import { speechText } from "../../spokenForm";

const WORDS_PER_SECOND = 2.6;
const MIN_DURATION_MS = 1200;

export class SilentTtsProvider implements TtsProvider {
  readonly name = "silent";

  isSupported(): boolean {
    return true;
  }

  speak(text: string, options?: SpeakOptions): SpeechHandle {
    // Through the spoken form too: it is what decides the duration, and a Hindi number is
    // several words where the digits were one, so the silent estimate would otherwise run short.
    const cleanText = options?.prepared ? text : speechText(text, options?.lang ?? "en");
    const wordCount = cleanText.split(/\s+/).filter((w) => w.length > 0).length;
    const rate = Math.max(0.5, Math.min(options?.rate ?? 1, 1.5));

    // Estimate duration: words / (words_per_sec * rate), minimum 1.2s
    const durationMs = Math.max(MIN_DURATION_MS, (wordCount / WORDS_PER_SECOND / rate) * 1000);

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let finishResolver: () => void = () => {};

    const finished = new Promise<void>((resolve) => {
      finishResolver = () => resolve();
      // This provider speaks nothing, so there is never a voice to name.
      options?.onStart?.({ voiceURI: null });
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
