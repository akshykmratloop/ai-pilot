/**
 * Fake TTS provider for testing: records spoken texts, deterministic output.
 */

import type { SpeakOptions, SpeechHandle, TtsProvider } from "../../types";
import { speechText } from "../../spokenForm";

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

  /** Nothing to wake; recorded so a test can prove the host reached for it. */
  primed = 0;

  prime(): void {
    this.primed += 1;
  }

  speak(text: string, options?: SpeakOptions): SpeechHandle {
    // The same transform as the real provider, because `spokenTexts` is what the contract
    // suite and the V5 assertion read: a fake that skipped it would prove nothing about Hindi.
    // `prepared` is honoured here too, or the contract row asserting a prepared string passes
    // through untouched would be testing the fake rather than the contract.
    const cleanText = options?.prepared ? text : speechText(text, options?.lang ?? "en");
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

    // No real voice, so no `voiceURI` — the same value the browser reports when it found none.
    options?.onStart?.({ voiceURI: null });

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
