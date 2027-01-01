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
    // `prepared` means the caller already ran `speechText` because it needed the spoken string
    // itself — the narration sequencer builds the caption from it. Transforming twice is not
    // harmless: `cleanForSpeech`'s line-marker strip is not idempotent.
    const cleanText = options?.prepared ? text : speechText(text, lang);
    const rate = Math.max(0.5, Math.min(options?.rate ?? 1, 1.5));

    return this.queueSpeech(cleanText, rate, lang, options);
  }

  /**
   * Speak nothing, inside a user gesture, so the first real utterance is not swallowed.
   *
   * An empty utterance is enough to wake the engine, and it is silent, so priming is never
   * audible. Guarded because a browser with no synthesis must not throw here — the gesture that
   * triggers this is the student starting a class.
   */
  prime(): void {
    if (!this.isSupported()) return;
    this.getSynthesis().speak(new SpeechSynthesisUtterance(""));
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
    let cancelled = false;
    let finishResolver: () => void = () => {};

    const finishedPromise = new Promise<void>((resolve) => {
      finishResolver = () => {
        finished = true;
        resolve();
      };
    });

    // Voice selection is async, so a cancel can land between this call and its `.then()`. Without
    // the flag, `synth.cancel()` runs against an empty queue and the utterances are enqueued
    // afterwards — speech that was cancelled before it began. Pre-existing, and the narration
    // sequencer opens this window once per SENTENCE instead of once per step.
    getVoices(this.getSynthesis())
      .then((voices) => {
        if (cancelled) return finishResolver();
        this.speakChunks(
          text,
          chunks,
          rate,
          lang,
          selectVoice(voices, lang),
          options,
          finishResolver,
        );
      })
      .catch(() => {
        if (cancelled) return finishResolver();
        this.speakChunks(text, chunks, rate, lang, undefined, options, finishResolver);
      });

    return createSpeechHandle(finishedPromise, () => {
      cancelled = true;
      if (!finished) synth.cancel();
    });
  }

  /**
   * Where each chunk starts in the text the caller gave us.
   *
   * A `boundary` event's `charIndex` is relative to ITS OWN utterance, and a long sentence is cut
   * into several; without this offset every boundary after the first chunk points at the wrong
   * word. Found by reading rather than by a failing test, because one sentence per utterance means
   * chunking almost never fires — which is exactly how it would have shipped unnoticed.
   *
   * Located by search rather than by adding lengths, because `chunkText` trims each chunk.
   */
  private static chunkOffsets(text: string, chunks: string[]): number[] {
    const offsets: number[] = [];
    let from = 0;
    for (const chunk of chunks) {
      const at = text.indexOf(chunk, from);
      const resolved = at === -1 ? from : at;
      offsets.push(resolved);
      from = resolved + chunk.length;
    }
    return offsets;
  }

  private speakChunks(
    text: string,
    chunks: string[],
    rate: number,
    lang: LangCode,
    voice: SpeechSynthesisVoice | undefined,
    options?: SpeakOptions,
    onFinish?: () => void,
  ): void {
    const synth = this.getSynthesis();
    const utterances: SpeechSynthesisUtterance[] = [];
    const offsets = WebSpeechTtsProvider.chunkOffsets(text, chunks);

    chunks.forEach((chunk, idx) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.rate = rate;
      // Set even when a voice was found: with no voice the tag is the only thing telling the
      // engine which language this is, and it is the difference between Devanagari read as
      // Hindi and Devanagari read as nothing at all.
      utterance.lang = LANGUAGES[lang].speechLang;
      if (voice) utterance.voice = voice;

      if (options?.onBoundary) {
        const offset = offsets[idx] ?? 0;
        utterance.onboundary = (event) => {
          // The spec's `name` is the boundary type; anything that is not a word is treated as a
          // sentence, because those are the only two the caption distinguishes.
          options.onBoundary?.({
            charIndex: offset + event.charIndex,
            kind: event.name === "word" ? "word" : "sentence",
          });
        };
      }

      if (idx === 0) {
        utterance.onstart = () => options?.onStart?.({ voiceURI: voice?.voiceURI ?? null });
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
