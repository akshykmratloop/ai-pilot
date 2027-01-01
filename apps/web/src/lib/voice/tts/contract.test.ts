// @vitest-environment node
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

    /**
     * Every provider takes the lesson's language and still finishes. What each one DOES with it
     * differs — a voice, a locale tag, nothing at all for the silent one — so the contract can
     * only assert that passing it is never a failure. The Hindi spoken form is asserted on the
     * fake below, where the text it sends is observable.
     */
    it("accepts the lesson's language and still completes", () => {
      const onEnd = vi.fn();
      const handle = provider.speak("पौधे 340 सेमी लंबे होते हैं।", { lang: "hi", onEnd });
      return handle.finished.then(() => expect(onEnd).toHaveBeenCalledOnce());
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

/**
 * The wiring, not the function: `spokenForm` has its own tests, and this asserts that a provider
 * actually runs the text through it. Without this, every unit test could pass while the string the
 * student hears still carried "340" and "50%".
 */
describe("what a provider sends to the synthesiser", () => {
  it("is the Hindi spoken form for a Hindi lesson", async () => {
    const provider = new FakeTtsProvider();
    await provider.speak("**340** सेमी और 50% पानी", { lang: "hi" }).finished;
    expect(provider.spokenTexts).toEqual(["तीन सौ चालीस सेमी और पचास प्रतिशत पानी"]);
  });

  it("is the text as written for an English lesson, markup aside", async () => {
    const provider = new FakeTtsProvider();
    await provider.speak("**340** cm and 50% water", { lang: "en" }).finished;
    expect(provider.spokenTexts).toEqual(["340 cm and 50% water"]);
  });
});
