import type { ErrorCode } from "../events";

/**
 * Every string either app shows, typed.
 *
 * Why a typed catalog rather than a key→string map: `Record<LangCode, Catalog>` in `index.ts`
 * makes a missing Hindi translation a **compile** error. A map keyed by `string` would make it a
 * runtime `undefined` that renders as nothing, which is exactly the failure a Hindi student would
 * see and an English-reading developer would not.
 *
 * Interpolated strings are functions, not templates with placeholders, for the same reason: a
 * translation that forgets the number cannot type-check.
 *
 * **Address form, stated:** the student-facing chrome uses तुम at every level. The narration's
 * तुम/आप split by age is the model's job (`LANGUAGE_GUIDE`, task 1.6 commit 2); the chrome cannot
 * do it, because these strings are chosen per language and would otherwise have to be keyed on
 * `Level` as well. Level-aware copy belongs with the level theming of task 4.5.
 */
export interface LauncherStrings {
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  /** Screen-reader heading for the start form. */
  formTitle: string;
  topicLabel: string;
  topicPlaceholder: string;
  topicHint: (min: number, max: number) => string;
  startClass: string;
  levelLabel: string;
  levelEarly: string;
  levelEarlyAges: string;
  levelPrimary: string;
  levelPrimaryAges: string;
  levelMiddle: string;
  levelMiddleAges: string;
  levelSenior: string;
  levelSeniorAges: string;
  examplesLabel: string;
  /**
   * The example chips. Translated, not transliterated: these are typed into the topic box and
   * sent to the planner, so a Hindi student must start a Hindi lesson from them.
   */
  examples: readonly string[];
  howTitle: string;
  howAskTitle: string;
  howAskText: string;
  howDrawTitle: string;
  howDrawText: string;
  howHandTitle: string;
  howHandText: string;
  trustLead: string;
  trustText: string;
  topicTooShort: (min: number) => string;
  topicTooLong: (max: number) => string;
  topicNothingVisible: string;
  topicInvalid: string;
  languageLabel: string;
}

export interface ClassroomStrings {
  phaseIdle: string;
  phasePlanning: string;
  phaseTeaching: string;
  phasePaused: string;
  phaseAnswering: string;
  phaseFinished: string;
  phaseError: string;
  controlsLabel: string;
  previousStep: string;
  nextStep: string;
  pause: string;
  play: string;
  raiseHand: string;
  stopListening: string;
  micUnsupportedTitle: string;
  explainDeeper: string;
  mute: string;
  unmute: string;
  stepRailLabel: string;
  planningStatus: string;
  teacherName: string;
  teacherPlanning: string;
  teacherReady: string;
  chatLogLabel: string;
  chatEmpty: string;
  messageLabel: string;
  chatPlaceholder: string;
  sendMessage: string;
  openingPreparing: string;
  openingDrawing: string;
  errorRefusedTitle: string;
  errorRefusedDetail: string;
  errorGenericTitle: string;
  errorGenericDetail: string;
  tryAnotherTopic: string;
  tryAgain: string;
  finishedTitle: string;
  finishedText: string;
  replay: string;
  newTopic: string;
  /** Sent to the tutor model by `usePlayer`, so it is content, not chrome. */
  deeperPrompt: string;
  /** `<iframe title>` on the board frame. */
  boardTitle: string;
}

export interface ShellStrings {
  appName: string;
  appDescription: string;
  homeLink: (appName: string) => string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  themeLabel: (current: string, next: string) => string;
  errorEyebrow: string;
  errorTitle: string;
  errorText: string;
  errorRetry: string;
  errorPickNew: string;
  errorReference: (digest: string) => string;
  notFoundMetaTitle: string;
  notFoundEyebrow: string;
  notFoundTitle: string;
  notFoundText: string;
  notFoundCta: string;
}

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

/**
 * What the API says to a student, in the lesson's language.
 *
 * **What is deliberately absent, and why.** Four API strings are NOT here, because nothing could
 * read a translation of them: `errorHandling.ts`'s "No such route." / "Request validation
 * failed." / "Invalid value" and `problem.ts`'s RFC 9457 `title` all fire before a lesson exists
 * — on an unknown route, or on a body that failed validation — so there is no request-scoped
 * language. The same is true of the 404 detail on the question and repair routes: the only path
 * that reaches it is the one where the lesson could not be found, which is exactly the path with
 * no lesson language to read. Localizing any of them needs a language source of its own (the
 * `aria_lang` cookie of commit 4a, or `Accept-Language`), which is a separate decision; a key
 * nothing can reach would just be a dead entry every language has to carry.
 */
export interface ApiStrings {
  /**
   * The kid-safe replacement for every error code. Read across languages this is `Localized`
   * (`language.ts`) per code; it lives here rather than as `Record<ErrorCode, Localized>` so one
   * file holds one language and the 200-line rule is met without a data-file exemption.
   */
  kidSafe: Record<ErrorCode, string>;
  teacherUnavailable: string;
  declineNarration: string;
  declineCaption: string;
  /** Title, caption and brief for an answer's picture — the brief reaches the visual model. */
  answerTitle: string;
  answerCaption: string;
  answerBrief: string;
  visualFailed: string;
  repairFailed: string;
  stepVisualFailed: string;
}

/**
 * The five domains, in the order the student meets them.
 *
 * This file is at 180 of its 200 lines. A sixth domain splits it per domain (one `types/*.ts`
 * beside each pair of dictionaries) rather than claiming an exemption the quality rule does not
 * grant — the same arithmetic that split the dictionaries in the first place.
 */
export interface Catalog {
  launcher: LauncherStrings;
  classroom: ClassroomStrings;
  shell: ShellStrings;
  voice: VoiceStrings;
  api: ApiStrings;
}
