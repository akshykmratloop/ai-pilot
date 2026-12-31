/**
 * React hook for TTS.
 * SSR-safe; cancels speech on unmount; stable callbacks.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createTts, getDefaultTts } from "./tts/registry";
import type { SpeakOptions, SpeechHandle, TtsProvider } from "./types";

export interface UseTtsResult {
  supported: boolean;
  speaking: boolean;
  speak: (text: string, options?: SpeakOptions) => SpeechHandle;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
}

/**
 * Hook to manage text-to-speech.
 * Returns provider, state, and methods.
 */
export function useTts(providerName?: string): UseTtsResult {
  const [supported, setSupported] = useState(false);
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

  return { supported, speaking, speak, cancel, pause, resume };
}
