/** Provider-neutral voice contracts. Vendor code lives in lib/voice/<vendor>/, never here. */

export type VoiceErrorCode = "unsupported" | "not_allowed" | "no_speech" | "network" | "unknown";

export class VoiceError extends Error {
  constructor(
    readonly code: VoiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "VoiceError";
  }
}

export interface SpeakOptions {
  /** 0.5 (slow) to 1.5 (fast); 1 is normal. */
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: VoiceError) => void;
}

export interface SpeechHandle {
  cancel(): void;
  pause(): void;
  resume(): void;
  /** Resolves when speech ends or is cancelled; never rejects. */
  readonly finished: Promise<void>;
}

/** Text-to-speech. `speak` cleans markdown/symbols itself so callers pass raw teacher text. */
export interface TtsProvider {
  readonly name: string;
  isSupported(): boolean;
  speak(text: string, options?: SpeakOptions): SpeechHandle;
  cancelAll(): void;
}

export interface SttHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onEnd: () => void;
  onError: (error: VoiceError) => void;
}

export interface SttSession {
  stop(): void;
}

/** Speech-to-text for the student's raised hand. */
export interface SttProvider {
  readonly name: string;
  isSupported(): boolean;
  start(handlers: SttHandlers): SttSession;
}
