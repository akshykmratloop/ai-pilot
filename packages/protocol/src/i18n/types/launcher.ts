/** The home screen: hero, start form, level choices, examples and the trust line. */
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
  /** The style picker on the launcher: the group sticks and the fan sheet they open. */
  styleLabel: string;
  styleAuto: string;
  styleAutoHint: string;
  styleGroupLabel: (group: string) => string;
  styleGroups: Readonly<Record<string, string>>;
  styleNoteLabel: string;
  styleChosen: (style: string) => string;
  styleClose: string;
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
