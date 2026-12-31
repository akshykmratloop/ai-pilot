import { CreateLessonRequestSchema, cleanText, type Level } from "@aipilot/protocol";
import { TOPIC_MAX_LENGTH, TOPIC_MIN_LENGTH } from "./constants";

export type TopicValidation =
  { ok: true; topic: string; level: Level } | { ok: false; message: string };

export const TOPIC_MESSAGES = {
  tooShort: `Tell Aria a bit more — at least ${TOPIC_MIN_LENGTH} letters.`,
  tooLong: `That's a long one! Keep it under ${TOPIC_MAX_LENGTH} characters.`,
  // Reached when the box is not empty but nothing in it is visible — invisible
  // formatting characters, a pasted bidi mark, whitespace. Tags are NOT this case: a
  // topic may contain '<' and '>', because they are how a student writes '5 < 10'.
  nothingVisible: "Aria can't see any letters there — try typing your topic in words.",
  invalid: "Please check your topic and try again.",
} as const;

/**
 * UX-only validation that mirrors the API contract (`CreateLessonRequestSchema`).
 * The backend remains the security gate; this just gives a friendly, early message.
 */
export function validateTopic(rawTopic: string, level: Level): TopicValidation {
  const result = CreateLessonRequestSchema.safeParse({ topic: rawTopic, level });
  if (result.success) {
    return { ok: true, topic: result.data.topic, level: result.data.level };
  }
  const code = result.error.issues[0]?.code;
  if (code === "too_big") return { ok: false, message: TOPIC_MESSAGES.tooLong };
  if (code === "too_small") {
    const typedSomethingInvisible = rawTopic.trim().length > 0 && cleanText(rawTopic).length === 0;
    return {
      ok: false,
      message: typedSomethingInvisible ? TOPIC_MESSAGES.nothingVisible : TOPIC_MESSAGES.tooShort,
    };
  }
  return { ok: false, message: TOPIC_MESSAGES.invalid };
}
