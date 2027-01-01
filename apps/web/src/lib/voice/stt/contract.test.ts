// @vitest-environment node
/**
 * Shared STT provider contract: all implementations must pass these tests.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import type { SttProvider, SttHandlers } from "../types";
import { FakeSttProvider } from "./fake/provider";

function runContractTests(name: string, createProvider: () => SttProvider) {
  describe(`STT Provider Contract: ${name}`, () => {
    let provider: SttProvider;

    beforeEach(() => {
      provider = createProvider();
    });

    it("is supported", () => {
      expect(provider.isSupported()).toBe(true);
    });

    it("start returns a session with stop method", () => {
      const handlers: SttHandlers = {
        onInterim: vi.fn(),
        onFinal: vi.fn(),
        onEnd: vi.fn(),
        onError: vi.fn(),
      };

      const session = provider.start(handlers);
      expect(typeof session.stop).toBe("function");
      session.stop();

      // Allow handlers to be called
      expect(handlers.onEnd).toHaveBeenCalledOnce();
    });

    it("stop is idempotent", () => {
      const onEnd = vi.fn();
      const handlers: SttHandlers = {
        onInterim: vi.fn(),
        onFinal: vi.fn(),
        onEnd,
        onError: vi.fn(),
      };

      const session = provider.start(handlers);
      session.stop();
      session.stop();

      // Should not throw
      expect(onEnd.mock.calls.length).toBeGreaterThanOrEqual(1);
    });
  });
}

// Run contract against all implementations
runContractTests("Fake", () => new FakeSttProvider());
