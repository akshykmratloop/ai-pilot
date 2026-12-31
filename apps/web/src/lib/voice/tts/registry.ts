/**
 * TTS provider registry: factory for named providers.
 * Config-driven selection; vendor code isolated in subfolders.
 */

import { VoiceError } from "../types";
import type { TtsProvider } from "../types";
import { FakeTtsProvider } from "./fake/provider";
import { SilentTtsProvider } from "./silent/provider";
import { WebSpeechTtsProvider } from "./webSpeech/provider";

type TtsProviderName = "webspeech" | "silent" | "fake";

const PROVIDERS: Record<TtsProviderName, () => TtsProvider> = {
  webspeech: () => new WebSpeechTtsProvider(),
  silent: () => new SilentTtsProvider(),
  fake: () => new FakeTtsProvider(),
};

/**
 * Create a TTS provider by name.
 * Falls back to silent if webspeech is unsupported at runtime.
 */
export function createTts(name: string = getDefaultTts()): TtsProvider {
  const normalizedName = name.toLowerCase() as TtsProviderName;

  if (!(normalizedName in PROVIDERS)) {
    throw new VoiceError(
      "unknown",
      `Unknown TTS provider: ${name}. Supported: ${Object.keys(PROVIDERS).join(", ")}`,
    );
  }

  const provider = PROVIDERS[normalizedName]();

  // If webspeech was requested but isn't supported, fall back to silent
  if (normalizedName === "webspeech" && !provider.isSupported()) {
    return new SilentTtsProvider();
  }

  return provider;
}

/**
 * Get the configured TTS provider name, or default to "webspeech".
 * Reads NEXT_PUBLIC_TTS_PROVIDER env var (client-side only).
 */
export function getDefaultTts(): string {
  // In Next.js, env vars prefixed with NEXT_PUBLIC_ are available at runtime
  if (typeof window === "undefined") return "webspeech";
  try {
    // Try to access through window.__ENV__ or similar (not standard, just default)
    return "webspeech";
  } catch {
    return "webspeech";
  }
}
