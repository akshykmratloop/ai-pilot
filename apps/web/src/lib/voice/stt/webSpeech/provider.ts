/**
 * Web Speech API STT provider.
 * Handles speech recognition for student input (raised hand/question).
 */

import { VoiceError } from "../../types";
import type { SttHandlers, SttProvider, SttSession } from "../../types";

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
  language: string;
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

export class WebSpeechSttProvider implements SttProvider {
  readonly name = "webspeech";
  private recognition: ISpeechRecognition | null = null;
  private currentSession: SttSession | null = null;

  isSupported(): boolean {
    if (typeof window === "undefined") return false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const windowAny = window as any;
    const SpeechRecognitionImpl = windowAny.SpeechRecognition || windowAny.webkitSpeechRecognition;
    return !!SpeechRecognitionImpl;
  }

  start(handlers: SttHandlers): SttSession {
    if (!this.isSupported()) {
      handlers.onError(new VoiceError("unsupported", "Speech recognition not supported"));
      handlers.onEnd();
      return { stop: () => {} };
    }

    if (!this.recognition) {
      this.recognition = this.createRecognition();
    }

    const recognition = this.recognition;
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const windowAny = window as any;
    const SpeechRecognitionImpl = windowAny.SpeechRecognition || windowAny.webkitSpeechRecognition;
    const recognition = new SpeechRecognitionImpl() as ISpeechRecognition;

    recognition.language = "en-US";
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
