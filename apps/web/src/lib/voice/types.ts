import type { LangCode } from "@aipilot/protocol";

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
  /**
   * The language to speak in. Defaults to `en` so existing callers are unchanged.
   *
   * It selects both the voice and the sentence-boundary rule, and it is the LESSON's language,
   * not the UI's — a Hindi narration read by an English voice is unintelligible, so getting
   * this wrong is not a cosmetic error.
   */
  lang?: LangCode;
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
  /**
   * Whether this provider can speak a language at all.
   *
   * Optional, and absent means yes: a vendor that synthesises from a model (Cartesia) has no
   * per-language voice list to consult, while the browser genuinely ships installs with no Hindi
   * voice. The caller uses a `false` to say so in the UI and keep teaching in text — never to
   * narrate Devanagari through an English voice, which is unintelligible.
   */
  hasVoiceFor?(lang: LangCode): Promise<boolean>;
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

export interface SttStartOptions {
  /**
   * The language to recognise. Defaults to `en`.
   *
   * Applied on EVERY `start()`, never once at construction: the recogniser instance is cached
   * and reused, so a tag set at creation would strand the first language a student picked for
   * the rest of the session.
   */
  lang?: LangCode;
}

/** Speech-to-text for the student's raised hand. */
export interface SttProvider {
  readonly name: string;
  isSupported(): boolean;
  start(handlers: SttHandlers, options?: SttStartOptions): SttSession;
}
