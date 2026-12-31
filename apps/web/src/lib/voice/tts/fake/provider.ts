/**
 * Fake TTS provider for testing: records spoken texts, deterministic output.
 */

import type { SpeakOptions, SpeechHandle, TtsProvider } from "../../types";
import { cleanForSpeech } from "../../speechClean";

export class FakeTtsProvider implements TtsProvider {
  readonly name = "fake";
  spokenTexts: string[] = [];
  private pendingResolvers: Array<() => void> = [];
  private autoFinish = true; // Auto-finish by default for tests

  /**
   * Configure whether speak() auto-finishes the promise immediately.
   */
  setAutoFinish(enabled: boolean): void {
    this.autoFinish = enabled;
  }

  /**
   * Finish the next pending speech manually (for manual test control).
   */
  finish(): void {
    const resolver = this.pendingResolvers.shift();
    resolver?.();
  }

  isSupported(): boolean {
    return true;
  }

  speak(text: string, options?: SpeakOptions): SpeechHandle {
    const cleanText = cleanForSpeech(text);
    this.spokenTexts.push(cleanText);

    let finishResolver: (() => void) | null = null;
    let isFinished = false;

    const finished = new Promise<void>((resolve) => {
      finishResolver = () => {
        if (!isFinished) {
          isFinished = true;
          resolve();
        }
      };
      if (this.autoFinish) {
        // Finish immediately
        finishResolver();
      } else {
        this.pendingResolvers.push(finishResolver);
      }
    });

    options?.onStart?.();

    if (this.autoFinish && finishResolver) {
      // Call onEnd after onStart to maintain order
      finishResolver = () => {
        // Already called
      };
      Promise.resolve().then(() => {
        options?.onEnd?.();
      });
    }

    return {
      finished,
      cancel(): void {
        finishResolver?.();
      },
      pause(): void {
        // No-op for fake
      },
      resume(): void {
        // No-op for fake
      },
    };
  }

  cancelAll(): void {
    this.spokenTexts = [];
    this.pendingResolvers.forEach((r) => r());
    this.pendingResolvers = [];
  }
}
