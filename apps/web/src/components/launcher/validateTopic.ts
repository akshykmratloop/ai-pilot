import {
  CreateLessonRequestSchema,
  cleanText,
  type LauncherStrings,
  type Level,
} from "@aipilot/protocol";
import { TOPIC_MAX_LENGTH, TOPIC_MIN_LENGTH } from "./constants";

export type TopicValidation =
  { ok: true; topic: string; level: Level } | { ok: false; message: string };

/**
 * The four messages this function can return, in the student's language.
 *
 * A function of the catalog rather than a module constant: the copy is per language now, and the
 * two bounds are per build. Keeping it here rather than inlining the catalog lookups below keeps
 * one place to read what this function can say.
 *
 * `nothingVisible` is reached when the box is not empty but nothing in it is visible — invisible
 * formatting characters, a pasted bidi mark, whitespace. Tags are NOT this case: a topic may
 * contain '<' and '>', because they are how a student writes '5 < 10'.
 */
export interface TopicMessages {
  tooShort: string;
  tooLong: string;
  nothingVisible: string;
  invalid: string;
}

export function topicMessages(copy: LauncherStrings): TopicMessages {
  return {
    tooShort: copy.topicTooShort(TOPIC_MIN_LENGTH),
    tooLong: copy.topicTooLong(TOPIC_MAX_LENGTH),
    nothingVisible: copy.topicNothingVisible,
    invalid: copy.topicInvalid,
  };
}

/**
 * UX-only validation that mirrors the API contract (`CreateLessonRequestSchema`).
 * The backend remains the security gate; this just gives a friendly, early message.
 */
export function validateTopic(
  rawTopic: string,
  level: Level,
  copy: LauncherStrings,
): TopicValidation {
  const result = CreateLessonRequestSchema.safeParse({ topic: rawTopic, level });
  if (result.success) {
    return { ok: true, topic: result.data.topic, level: result.data.level };
  }
  const messages = topicMessages(copy);
  const code = result.error.issues[0]?.code;
  if (code === "too_big") return { ok: false, message: messages.tooLong };
  if (code === "too_small") {
    const typedSomethingInvisible = rawTopic.trim().length > 0 && cleanText(rawTopic).length === 0;
    return {
      ok: false,
      message: typedSomethingInvisible ? messages.nothingVisible : messages.tooShort,
    };
  }
  return { ok: false, message: messages.invalid };
}
