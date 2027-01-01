import type { ErrorCode } from "../../events";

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
 *
 * `visualGone` is the exception that proves the rule: it is a 404 detail too, but the only way to
 * reach it is with a lesson that WAS found and simply does not hold the named picture — so the
 * lesson's language is right there to say it in.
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
  /** A repair or restyle named a picture this lesson does not hold — nothing was drawn. */
  visualGone: string;
  stepVisualFailed: string;
}
