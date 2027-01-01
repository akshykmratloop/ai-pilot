/**
 * React hook for TTS.
 * SSR-safe; cancels speech on unmount; stable callbacks.
 */

import type { LangCode } from "@aipilot/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { createTts, getDefaultTts } from "./tts/registry";
import type { SpeakOptions, SpeechHandle, TtsProvider } from "./types";

export interface UseTtsResult {
  supported: boolean;
  speaking: boolean;
  /** True once the provider has said it has no voice for `lang`. Drives the no-voice banner. */
  voiceMissing: boolean;
  speak: (text: string, options?: SpeakOptions) => SpeechHandle;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
}

/**
 * Hook to manage text-to-speech.
 * Returns provider, state, and methods.
 */
export function useTts(lang: LangCode = "en", providerName?: string): UseTtsResult {
  const [supported, setSupported] = useState(false);
  const [voiceMissing, setVoiceMissing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const providerRef = useRef<TtsProvider | null>(null);
  const currentHandleRef = useRef<SpeechHandle | null>(null);

  // Initialize provider (lazy, SSR-safe)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const name = providerName || getDefaultTts();
    const provider = createTts(name);
    providerRef.current = provider;
    setSupported(provider.isSupported());
  }, [providerName]);

  // Asked per language, because the answer changes with it: a browser with an English voice and
  // no Hindi one is the common case on Windows, not an edge case.
  useEffect(() => {
    let current = true;
    const provider = providerRef.current;
    if (!provider?.isSupported() || !provider.hasVoiceFor) {
      setVoiceMissing(false);
      return;
    }
    void provider.hasVoiceFor(lang).then((has) => {
      if (current) setVoiceMissing(!has);
    });
    return () => {
      current = false;
    };
  }, [lang, supported]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (currentHandleRef.current) {
        currentHandleRef.current.cancel();
      }
      providerRef.current?.cancelAll();
    };
  }, []);

  const speak = useCallback((text: string, options?: SpeakOptions): SpeechHandle => {
    if (!providerRef.current) {
      return {
        finished: Promise.resolve(),
        cancel: () => {},
        pause: () => {},
        resume: () => {},
      };
    }

    setSpeaking(true);

    const handle = providerRef.current.speak(text, {
      ...options,
      onEnd: () => {
        setSpeaking(false);
        options?.onEnd?.();
      },
    });

    currentHandleRef.current = handle;

    // Track when speech finishes
    handle.finished.then(() => {
      if (currentHandleRef.current === handle) {
        setSpeaking(false);
      }
    });

    return handle;
  }, []);

  const cancel = useCallback(() => {
    if (currentHandleRef.current) {
      currentHandleRef.current.cancel();
    }
  }, []);

  const pause = useCallback(() => {
    if (currentHandleRef.current) {
      currentHandleRef.current.pause();
    }
  }, []);

  const resume = useCallback(() => {
    if (currentHandleRef.current) {
      currentHandleRef.current.resume();
    }
  }, []);

  return { supported, speaking, voiceMissing, speak, cancel, pause, resume };
}
