import type { LangCode, HtmlBoardItem, StyleId, VisualKind, VisualOrigin } from "@aipilot/protocol";

/**
 * Real uuids, not readable labels like "v1".
 *
 * `LessonEventSchema` parses `visualId` as a uuid on every frame, and `RepairVisualRequestSchema`
 * parses it again before a repair is sent — a placeholder id makes the repair fail validation
 * inside the client and never leave it, which looks exactly like "the repair was not requested".
 */
export const VISUAL_IDS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
] as const;

export interface BoardItemOptions {
  visualId?: string;
  stepIndex?: number;
  origin?: VisualOrigin;
  kind?: VisualKind;
  html?: string;
  lang?: LangCode;
  style?: StyleId;
}

/** One picture on the board, with the flat shape spelled out so tests never build `body` by hand. */
export function boardItem(options: BoardItemOptions = {}): HtmlBoardItem {
  const {
    visualId = VISUAL_IDS[0],
    stepIndex = 0,
    origin = "plan",
    kind = "svg",
    html = "<svg></svg>",
    // The language the picture was DRAWN in, which after a mid-class switch is not the lesson's.
    lang = "en",
    // The style it was DRAWN in, which after a restyle is not the step's planned style.
    style = "flat_vector" as const,
  } = options;
  return { visualId, stepIndex, origin, lang, style, body: { format: "html", kind, html } };
}
