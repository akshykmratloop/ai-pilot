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
  /**
   * The Start affordance, shown only when the browser says this document has never been
   * interacted with — a deep link opened in a fresh tab. A lesson that began there would be
   * silent, because no browser speaks without a gesture first.
   */
  startClassTitle: string;
  startClassDetail: string;
  startClass: string;
  /** The speaking-speed control: one rung per press, shown as a multiple of the level's pace. */
  speakSlower: string;
  speakFaster: string;
  speedLabel: (factor: string) => string;
  finishedTitle: string;
  finishedText: string;
  replay: string;
  newTopic: string;
  /** Sent to the tutor model by `usePlayer`, so it is content, not chrome. */
  deeperPrompt: string;
  /** `<iframe title>` on the board frame. */
  boardTitle: string;
  /**
   * What the client says when a request fails before any stream event arrives.
   *
   * The client-side twin of `ApiStrings.kidSafe`: the API never answered, so there is no server
   * message to show. They render through the same `ErrorState`, and the audit in commit 4c missed
   * them — `lib/api/errors.ts` and `useClassroom.ts` hold them, and neither reads like a copy file.
   */
  invalidTopic: string;
  invalidQuestion: string;
  apiGeneric: string;
  apiOffline: string;
  apiBadRequest: string;
  apiLessonGone: string;
  apiBusy: string;
  apiBusyIn: (seconds: number) => string;
  apiUnavailable: string;
  /** The group label on the classroom header's language control. */
  languageSwitchLabel: string;
  /** The style control in the classroom header, and what it says when a restyle fails. */
  /**
   * Takes the text the control is SHOWING, because the accessible name has to contain it.
   *
   * WCAG 2.5.3 "Label in Name" (Level A): the control's visible text is the style's own name, so a
   * speech-control user says "click Flat vector" and expects that to work. A fixed label of
   * "Drawing style" does not contain the visible text, which is a serious
   * `label-content-name-mismatch` — found by the browser axe run in `e2e/a11y.spec.ts`, and
   * invisible to both the jsdom baseline (never renders the classroom) and the token arithmetic
   * (no hex changes).
   */
  styleSwitchLabel: (shown: string) => string;
  styleSwitchBusy: string;
  restyleFailed: string;
  /**
   * The chip on a step taught before a mid-class switch, naming the language it was taught in.
   *
   * A function because the language is named in its own script — "Taught in हिन्दी" — and the
   * name comes from the registry, not from this dictionary.
   */
  stepTaughtIn: (nativeName: string) => string;
}
