import type { VoiceError, VoiceErrorCode } from "@/lib/voice";

const MIC_MESSAGES: Record<VoiceErrorCode, string> = {
  not_allowed: "Microphone access was blocked. You can still type your question.",
  no_speech: "I didn't hear anything. Try again, or type your question.",
  network: "Voice input lost its connection. Try again, or type your question.",
  unsupported: "Voice input isn't supported in this browser. Type your question instead.",
  unknown: "The microphone had a problem. You can still type your question.",
};

export function micMessageFor(error: VoiceError | null): string | null {
  return error ? MIC_MESSAGES[error.code] : null;
}
