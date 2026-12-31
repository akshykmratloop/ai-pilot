/**
 * Web Speech API TTS provider.
 * Chunks long text to avoid Chrome's ~15s truncation bug.
 * Picks best English voice; queues chunks; handles errors.
 */

import { VoiceError } from "../../types";
import type { SpeakOptions, SpeechHandle, TtsProvider } from "../../types";
import { cleanForSpeech } from "../../speechClean";
import { createSpeechHandle } from "./helpers";
import { getVoices, selectVoice } from "./voiceSelection";

const MAX_CHUNK_LENGTH = 180; // Chrome truncates long utterances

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

    const cleanText = cleanForSpeech(text);
    const rate = Math.max(0.5, Math.min(options?.rate ?? 1, 1.5));

    return this.queueSpeech(cleanText, rate, options);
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

  private queueSpeech(text: string, rate: number, options?: SpeakOptions): SpeechHandle {
    const chunks = this.chunkText(text);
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
        const voice = selectVoice(voices);
        this.speakChunks(chunks, rate, voice, options, finishResolver);
      })
      .catch(() => {
        // If voice selection fails, still try to speak
        this.speakChunks(chunks, rate, undefined, options, finishResolver);
      });

    return createSpeechHandle(finishedPromise, () => {
      if (!finished) synth.cancel();
    });
  }

  private speakChunks(
    chunks: string[],
    rate: number,
    voice: SpeechSynthesisVoice | undefined,
    options?: SpeakOptions,
    onFinish?: () => void,
  ): void {
    const synth = this.getSynthesis();
    const utterances: SpeechSynthesisUtterance[] = [];

    chunks.forEach((chunk, idx) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.rate = rate;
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

  private chunkText(text: string): string[] {
    if (text.length <= MAX_CHUNK_LENGTH) {
      return [text];
    }

    const chunks: string[] = [];
    let remaining = text;

    while (remaining.length > 0) {
      let chunk: string;
      if (remaining.length <= MAX_CHUNK_LENGTH) {
        chunk = remaining;
        remaining = "";
      } else {
        // Find a good break point (space or punctuation)
        const breakPoint = this.findBreakPoint(remaining, MAX_CHUNK_LENGTH);
        chunk = remaining.slice(0, breakPoint).trim();
        remaining = remaining.slice(breakPoint).trim();
      }

      if (chunk) chunks.push(chunk);
    }

    return chunks.length > 0 ? chunks : [text];
  }

  private findBreakPoint(text: string, maxLen: number): number {
    // Try to break at sentence boundary
    for (let i = maxLen; i >= maxLen - 50 && i > 0; i--) {
      const char = text[i - 1];
      if (char && /[.!?]/.test(char)) {
        return i;
      }
    }
    // Fall back to space
    for (let i = maxLen; i >= maxLen - 50 && i > 0; i--) {
      const char = text[i];
      if (char && /\s/.test(char)) {
        return i;
      }
    }
    return maxLen;
  }
}

function mapErrorCode(error: SpeechSynthesisErrorCode): "not_allowed" | "interrupted" | "unknown" {
  if (error === "not-allowed") return "not_allowed";
  if (error === "interrupted" || error === "canceled") return "interrupted";
  return "unknown";
}
