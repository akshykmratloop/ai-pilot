/**
 * STT provider registry: factory for named providers.
 * Vendor code isolated in subfolders.
 */

import { VoiceError } from "../types";
import type { SttProvider } from "../types";
import { FakeSttProvider } from "./fake/provider";
import { WebSpeechSttProvider } from "./webSpeech/provider";

type SttProviderName = "webspeech" | "fake";

const PROVIDERS: Record<SttProviderName, () => SttProvider> = {
  webspeech: () => new WebSpeechSttProvider(),
  fake: () => new FakeSttProvider(),
};

/**
 * Create an STT provider by name.
 */
export function createStt(name: string = getDefaultStt()): SttProvider {
  const normalizedName = name.toLowerCase() as SttProviderName;

  if (!(normalizedName in PROVIDERS)) {
    throw new VoiceError(
      "unknown",
      `Unknown STT provider: ${name}. Supported: ${Object.keys(PROVIDERS).join(", ")}`,
    );
  }

  return PROVIDERS[normalizedName]();
}

/**
 * Get the configured STT provider name, or default to "webspeech".
 * Reads NEXT_PUBLIC_STT_PROVIDER env var (client-side only).
 */
export function getDefaultStt(): string {
  // Default to webspeech; env var support can be added later if needed
  if (typeof window === "undefined") return "webspeech";
  return "webspeech";
}
