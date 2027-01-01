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

/**
 * Where the voice has got to, reported as it speaks (task 1.10, requirement D5/D6).
 *
 * `charIndex` indexes the string the SYNTHESISER was given — after `speechText` — not the
 * narration as the model wrote it. The two differ whenever the spoken form spells a numeral, and
 * they differ by a changing number of words, which is why the caption is built from the spoken
 * string rather than mapped back to the written one.
 *
 * `charLength` is deliberately not carried. MDN: the engine returns 0 when it cannot determine
 * it, so a legitimate 0 is indistinguishable from a real count and no caller can branch on it.
 */
export interface SpeechBoundary {
  readonly charIndex: number;
  readonly kind: "word" | "sentence";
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
  /**
   * `text` has already been through `speechText`, so the provider must not transform it again.
   *
   * Set only by the narration sequencer, which needs the spoken string itself to build the
   * caption and therefore computes it before calling. `cleanForSpeech` is NOT idempotent — the
   * line-marker strip takes "- - hello" to "- hello" and then to "hello" — so a second pass is
   * not harmless and this cannot be left to chance. Every other caller omits it and keeps the
   * guarantee that a vendor module cannot forget the transform.
   */
  prepared?: boolean;
  /**
   * Speech has begun, and which voice is saying it.
   *
   * The voice identity is reported here because the provider chooses it internally and nothing
   * else can see it — and the caption's tier cache is keyed per voice, because whether a voice
   * emits word boundaries at all is a property of that voice. `null` when none was found, which
   * is the same state `hasVoiceFor` reports as false.
   */
  onStart?: (info: { voiceURI: string | null }) => void;
  onEnd?: () => void;
  onError?: (error: VoiceError) => void;
  /** Fired as the voice passes each word or sentence, when the engine reports boundaries at all. */
  onBoundary?: (at: SpeechBoundary) => void;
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
  /**
   * Wake the audio path inside a user gesture, before the first real utterance.
   *
   * Optional, and absent means nothing is needed. It lives on the provider rather than in a
   * standalone unlock module so that touching `window.speechSynthesis` stays inside
   * `tts/webspeech/`, which is the rule the first line of this file states. Task 2.8's Cartesia
   * rung is where `AudioContext.resume()` will go, for the same reason.
   */
  prime?(): void;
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
