/**
 * What the microphone and the voice say.
 *
 * Only what a student reads. Two neighbouring sets of strings are deliberately NOT here, both
 * because nothing renders them: the board frame's three runtime failures (`bridge.ts`,
 * `prepareVisual.ts`), which travel to the repair model as `errorMessage` and are read by
 * `runtimeErrorPrompt`; and `VoiceError.message`, because `micMessageFor` maps the error's CODE
 * to one of the five above and never shows the message it carries. Both are diagnostics.
 */
export interface VoiceStrings {
  micNotAllowed: string;
  micNoSpeech: string;
  micNetwork: string;
  micUnsupported: string;
  micUnknown: string;
  /** The no-voice banner (task 1.6 commit 4b): the browser has no voice for this language. */
  noVoiceForLanguage: (nativeName: string) => string;
}
