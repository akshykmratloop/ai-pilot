/**
 * Fake STT provider for testing: simulates user input, deterministic.
 */

import type { LangCode } from "@aipilot/protocol";
import type { SttHandlers, SttProvider, SttSession, SttStartOptions } from "../../types";

export class FakeSttProvider implements SttProvider {
  readonly name = "fake";
  private currentHandlers: SttHandlers | null = null;
  private currentSession: FakeSttSession | null = null;
  /** What the last `start()` was asked to recognise, so a test can assert the tag reached it. */
  lastLang: LangCode = "en";

  isSupported(): boolean {
    return true;
  }

  start(handlers: SttHandlers, options?: SttStartOptions): SttSession {
    this.currentHandlers = handlers;
    this.lastLang = options?.lang ?? "en";
    this.currentSession = new FakeSttSession(() => {
      handlers.onEnd();
      this.currentHandlers = null;
      this.currentSession = null;
    });
    return this.currentSession;
  }

  /**
   * Inject interim text (for testing).
   */
  injectInterim(text: string): void {
    this.currentHandlers?.onInterim(text);
  }

  /**
   * Inject final text (for testing).
   */
  injectFinal(text: string): void {
    this.currentHandlers?.onFinal(text);
  }

  /**
   * End the session (for testing).
   */
  end(): void {
    this.currentSession?.stop();
  }
}

class FakeSttSession implements SttSession {
  private onStop: () => void;
  private stopped = false;

  constructor(onStop: () => void) {
    this.onStop = onStop;
  }

  stop(): void {
    if (!this.stopped) {
      this.stopped = true;
      this.onStop();
    }
  }
}
