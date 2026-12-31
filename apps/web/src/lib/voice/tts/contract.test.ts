/**
 * Shared TTS provider contract: all implementations must pass these tests.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { TtsProvider } from "../types";
import { FakeTtsProvider } from "./fake/provider";
import { SilentTtsProvider } from "./silent/provider";

function runContractTests(name: string, createProvider: () => TtsProvider) {
  describe(`TTS Provider Contract: ${name}`, () => {
    let provider: TtsProvider;

    beforeEach(() => {
      provider = createProvider();
    });

    afterEach(() => {
      provider.cancelAll();
    });

    it("is supported", () => {
      expect(provider.isSupported()).toBe(true);
    });

    it("speak returns a valid handle", () => {
      const handle = provider.speak("hello world");
      expect(handle.finished).toBeInstanceOf(Promise);
      expect(typeof handle.cancel).toBe("function");
      expect(typeof handle.pause).toBe("function");
      expect(typeof handle.resume).toBe("function");
    });

    it("calls onStart callback", () => {
      const onStart = vi.fn();
      provider.speak("hello", { onStart });
      expect(onStart).toHaveBeenCalledOnce();
    });

    it("calls onEnd exactly once", () => {
      const onEnd = vi.fn();
      const handle = provider.speak("hello", { onEnd });

      return handle.finished.then(() => {
        expect(onEnd).toHaveBeenCalledOnce();
      });
    });

    it("does not error on pause/resume", () => {
      const handle = provider.speak("hello");
      expect(() => {
        handle.pause();
        handle.resume();
      }).not.toThrow();
    });

    it("cancel stops speech", () => {
      const onEnd = vi.fn();
      const handle = provider.speak("hello", { onEnd });

      handle.cancel();
      return handle.finished;
    });

    it("cancelAll stops all speech", () => {
      const onEnd1 = vi.fn();
      const onEnd2 = vi.fn();

      const handle1 = provider.speak("text1", { onEnd: onEnd1 });
      const handle2 = provider.speak("text2", { onEnd: onEnd2 });

      provider.cancelAll();

      return Promise.all([handle1.finished, handle2.finished]);
    });
  });
}

// Run contract against all implementations
runContractTests("Fake", () => new FakeTtsProvider());
runContractTests("Silent", () => new SilentTtsProvider());
