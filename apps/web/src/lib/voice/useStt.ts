/**
 * React hook for STT (speech recognition).
 * SSR-safe; stops on unmount; stable callbacks.
 */

import type { LangCode } from "@aipilot/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { createStt, getDefaultStt } from "./stt/registry";
import type { SttProvider, VoiceError } from "./types";

export interface UseSttResult {
  supported: boolean;
  listening: boolean;
  interim: string;
  error: VoiceError | null;
  start: (onFinal: (text: string) => void) => void;
  stop: () => void;
}

/**
 * Hook to manage speech-to-text.
 * Returns provider, state, and methods.
 */
export function useStt(lang: LangCode = "en", providerName?: string): UseSttResult {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<VoiceError | null>(null);
  const providerRef = useRef<SttProvider | null>(null);
  const sessionRef = useRef<ReturnType<SttProvider["start"]> | null>(null);
  const onFinalRef = useRef<((text: string) => void) | null>(null);

  // Initialize provider (lazy, SSR-safe)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const name = providerName || getDefaultStt();
    const provider = createStt(name);
    providerRef.current = provider;
    setSupported(provider.isSupported());
  }, [providerName]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        sessionRef.current.stop();
      }
    };
  }, []);

  const start = useCallback(
    (onFinal: (text: string) => void) => {
      if (!providerRef.current || !providerRef.current.isSupported()) {
        return;
      }

      setListening(true);
      setInterim("");
      setError(null);
      onFinalRef.current = onFinal;

      const session = providerRef.current.start(
        {
          onInterim: (text) => setInterim(text),
          onFinal: (text) => onFinal(text),
          onEnd: () => {
            setListening(false);
            sessionRef.current = null;
          },
          onError: (err) => {
            setError(err);
            setListening(false);
            sessionRef.current = null;
          },
        },
        // Per start, so the tag follows a language the student changed mid-session.
        { lang },
      );

      sessionRef.current = session;
    },
    [lang],
  );

  const stop = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.stop();
      sessionRef.current = null;
      setListening(false);
    }
  }, []);

  return { supported, listening, interim, error, start, stop };
}
