import type { VoiceStrings } from "../types";

export const EN_VOICE: VoiceStrings = {
  micNotAllowed: "Microphone access was blocked. You can still type your question.",
  micNoSpeech: "I didn't hear anything. Try again, or type your question.",
  micNetwork: "Voice input lost its connection. Try again, or type your question.",
  micUnsupported: "Voice input isn't supported in this browser. Type your question instead.",
  micUnknown: "The microphone had a problem. You can still type your question.",
  speechUnsupported: "Speech synthesis not supported",
  noVoiceForLanguage: (nativeName) =>
    `This browser has no ${nativeName} voice, so the lesson is written but not spoken.`,
  boardReadyTimeout: "The picture took too long to draw",
  boardUnavailable: "The blackboard frame could not start",
  boardTooLarge: "The picture was too big to draw",
};
