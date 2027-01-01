/**
 * Web Speech API TTS provider.
 * Chunks long text to avoid Chrome's ~15s truncation bug.
 * Picks the best voice for the lesson's language; queues chunks; handles errors.
 */

import { LANGUAGES, type LangCode } from "@aipilot/protocol";
import { VoiceError } from "../../types";
import type { SpeakOptions, SpeechHandle, TtsProvider } from "../../types";
import { speechText } from "../../spokenForm";
import { chunkText } from "./chunking";
import { createSpeechHandle } from "./helpers";
import { getVoices, selectVoice } from "./voiceSelection";

export class WebSpeechTtsProvider implements TtsProvider {
  readonly name = "webspeech";
  private utterances: SpeechSynthesisUtterance[] = [];
  private speechSynthesis: SpeechSynthesis | null = null;

  isSupported(): boolean {
    if (typeof window === "undefined") return false;
    return "speechSynthesis" in window;
  }

  speak(text: string, options?: SpeakOptions): SpeechHandle {
    if (!this.isSupported()) {
      const error = new VoiceError("unsupported", "Speech synthesis not supported");
      options?.onError?.(error);
      return createSpeechHandle(Promise.resolve(), () => {});
    }

    const lang = options?.lang ?? "en";
    const cleanText = speechText(text, lang);
    const rate = Math.max(0.5, Math.min(options?.rate ?? 1, 1.5));

    return this.queueSpeech(cleanText, rate, lang, options);
  }

  async hasVoiceFor(lang: LangCode): Promise<boolean> {
    if (!this.isSupported()) return false;
    return selectVoice(await getVoices(this.getSynthesis()), lang) !== undefined;
  }

  cancelAll(): void {
    if (!this.speechSynthesis) return;
    this.speechSynthesis.cancel();
    this.utterances = [];
  }

  private getSynthesis(): SpeechSynthesis {
    if (!this.speechSynthesis) {
      this.speechSynthesis = window.speechSynthesis;
    }
    return this.speechSynthesis;
  }

  private queueSpeech(
    text: string,
    rate: number,
    lang: LangCode,
    options?: SpeakOptions,
  ): SpeechHandle {
    const chunks = chunkText(text, lang);
    const synth = this.getSynthesis();
    let finished = false;
    let finishResolver: () => void = () => {};

    const finishedPromise = new Promise<void>((resolve) => {
      finishResolver = () => {
        finished = true;
        resolve();
      };
    });

    // Start voice selection in background
    getVoices(this.getSynthesis())
      .then((voices) => {
        const voice = selectVoice(voices, lang);
        this.speakChunks(chunks, rate, lang, voice, options, finishResolver);
      })
      .catch(() => {
        // If voice selection fails, still try to speak
        this.speakChunks(chunks, rate, lang, undefined, options, finishResolver);
      });

    return createSpeechHandle(finishedPromise, () => {
      if (!finished) synth.cancel();
    });
  }

  private speakChunks(
    chunks: string[],
    rate: number,
    lang: LangCode,
    voice: SpeechSynthesisVoice | undefined,
    options?: SpeakOptions,
    onFinish?: () => void,
  ): void {
    const synth = this.getSynthesis();
    const utterances: SpeechSynthesisUtterance[] = [];

    chunks.forEach((chunk, idx) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.rate = rate;
      // Set even when a voice was found: with no voice the tag is the only thing telling the
      // engine which language this is, and it is the difference between Devanagari read as
      // Hindi and Devanagari read as nothing at all.
      utterance.lang = LANGUAGES[lang].speechLang;
      if (voice) utterance.voice = voice;

      if (idx === 0) {
        utterance.onstart = () => options?.onStart?.();
      }

      if (idx === chunks.length - 1) {
        utterance.onend = () => {
          // A Set, not `utterances.includes`: that was a scan per surviving utterance,
          // and this runs at the end of every spoken sentence.
          const mine = new Set(utterances);
          this.utterances = this.utterances.filter((u) => !mine.has(u));
          options?.onEnd?.();
          onFinish?.();
        };
      }

      utterance.onerror = (event) => {
        const errorCode = mapErrorCode(event.error);
        if (errorCode !== "interrupted") {
          options?.onError?.(new VoiceError(errorCode, `Speech synthesis error: ${event.error}`));
        }
        onFinish?.();
      };

      utterances.push(utterance);
      this.utterances.push(utterance);
    });

    // Speak all chunks
    utterances.forEach((u) => synth.speak(u));
  }
}

function mapErrorCode(error: SpeechSynthesisErrorCode): "not_allowed" | "interrupted" | "unknown" {
  if (error === "not-allowed") return "not_allowed";
  if (error === "interrupted" || error === "canceled") return "interrupted";
  return "unknown";
}
