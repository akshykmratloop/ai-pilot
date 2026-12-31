import type { VoiceStrings } from "@aipilot/protocol";
import type { VoiceError, VoiceErrorCode } from "@/lib/voice";

/**
 * The recogniser's failure, said to a child in their language.
 *
 * `copy` is an argument rather than a `useStrings()` call because this is a pure function the
 * player calls while building its return value, not a component — and a hook here would make it
 * one.
 */
export function micMessageFor(error: VoiceError | null, copy: VoiceStrings): string | null {
  if (!error) return null;
  const messages: Record<VoiceErrorCode, string> = {
    not_allowed: copy.micNotAllowed,
    no_speech: copy.micNoSpeech,
    network: copy.micNetwork,
    unsupported: copy.micUnsupported,
    unknown: copy.micUnknown,
  };
  return messages[error.code];
}
