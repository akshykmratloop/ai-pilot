/**
 * Web Speech API STT provider.
 * Handles speech recognition for student input (raised hand/question).
 */

import { LANGUAGES } from "@aipilot/protocol";
import { VoiceError } from "../../types";
import type { SttHandlers, SttProvider, SttSession, SttStartOptions } from "../../types";

// Minimal type definitions for Web Speech API (not in standard DOM types)
interface ISpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: ISpeechRecognitionResult[];
}

interface ISpeechRecognitionErrorEvent extends Event {
  error: SpeechRecognitionErrorCode;
}

interface ISpeechRecognitionResult {
  [index: number]: SpeechRecognitionAlternative;
  readonly isFinal: boolean;
  readonly length: number;
}

interface ISpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

type SpeechRecognitionErrorCode =
  "network" | "no-speech" | "audio-capture" | "not-allowed" | "service-not-allowed" | "unknown";

interface ISpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: ((event: Event) => void) | null;
  onresult: ((event: ISpeechRecognitionEvent) => void) | null;
  onerror: ((event: ISpeechRecognitionErrorEvent) => void) | null;
  onend: ((event: Event) => void) | null;
  start(): void;
  stop(): void;
}

interface SpeechRecognitionConstructor {
  new (): ISpeechRecognition;
}

interface SpeechWindow {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function recognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as Window & SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

export class WebSpeechSttProvider implements SttProvider {
  readonly name = "webspeech";
  private recognition: ISpeechRecognition | null = null;
  private currentSession: SttSession | null = null;

  isSupported(): boolean {
    return recognitionConstructor() !== null;
  }

  start(handlers: SttHandlers, options?: SttStartOptions): SttSession {
    if (!this.isSupported()) {
      handlers.onError(new VoiceError("unsupported", "Speech recognition not supported"));
      handlers.onEnd();
      return { stop: () => {} };
    }

    if (!this.recognition) {
      this.recognition = this.createRecognition();
    }

    const recognition = this.recognition;
    // Set per start, not at creation: the instance above is cached and reused, so a tag assigned
    // once would keep the session in whatever language the student first picked. Never a literal
    // and never derived from `htmlLang` — a document tag and a recogniser tag are different
    // fields with different right answers (`language.ts`).
    recognition.lang = LANGUAGES[options?.lang ?? "en"].speechLang;
    const isAlreadyListening = this.currentSession !== null;

    // Reset state
    let onEndCalled = false;
    const callOnEndOnce = () => {
      if (!onEndCalled) {
        onEndCalled = true;
        handlers.onEnd();
      }
    };

    recognition.onstart = () => {};

    recognition.onresult = (event: ISpeechRecognitionEvent) => {
      let interimText = "";
      let finalText = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i] as ISpeechRecognitionResult;
        const transcript = (result[0] as ISpeechRecognitionAlternative).transcript;
        if (result.isFinal) {
          finalText += transcript;
        } else {
          interimText += transcript;
        }
      }

      if (interimText) handlers.onInterim(interimText);
      if (finalText) handlers.onFinal(finalText);
    };

    recognition.onerror = (event: ISpeechRecognitionErrorEvent) => {
      const errorCode = mapErrorCode(event.error);
      handlers.onError(new VoiceError(errorCode, `Speech recognition error: ${event.error}`));
    };

    recognition.onend = () => {
      this.currentSession = null;
      callOnEndOnce();
    };

    this.currentSession = { stop: () => recognition.stop() };

    if (!isAlreadyListening) {
      recognition.start();
    }

    return this.currentSession;
  }

  private createRecognition(): ISpeechRecognition {
    const Recognition = recognitionConstructor();
    if (!Recognition) throw new VoiceError("unsupported", "Speech recognition not supported");
    const recognition = new Recognition();

    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    return recognition;
  }
}

function mapErrorCode(
  error: SpeechRecognitionErrorCode,
): "not_allowed" | "no_speech" | "network" | "unknown" {
  const codeMap: Record<string, "not_allowed" | "no_speech" | "network" | "unknown"> = {
    "not-allowed": "not_allowed",
    "service-not-allowed": "not_allowed",
    "no-speech": "no_speech",
    network: "network",
    "audio-capture": "unknown",
  };

  return codeMap[error] || "unknown";
}
