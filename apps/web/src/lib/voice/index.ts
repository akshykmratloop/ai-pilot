/**
 * Browser voice layer: TTS (speaker) + STT (microphone) + cleaning.
 * Public API for use throughout the app.
 */

export { VoiceError, type VoiceErrorCode } from "./types";
export type {
  SpeakOptions,
  SpeechHandle,
  TtsProvider,
  SttHandlers,
  SttProvider,
  SttSession,
} from "./types";

export { cleanForSpeech } from "./speechClean";
export { hindiCardinal, hindiNumber, toLatinDigits } from "./hindiNumbers";
export { SPOKEN_FORM_LANGS, speechText, spokenForm } from "./spokenForm";

export { createTts, getDefaultTts } from "./tts/registry";
export { useTts, type UseTtsResult } from "./useTts";

export { createStt, getDefaultStt } from "./stt/registry";
export { useStt, type UseSttResult } from "./useStt";
