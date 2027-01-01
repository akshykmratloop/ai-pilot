import {
  CreateLessonRequestSchema,
  type LangCode,
  type Level,
  type StyleChoice,
} from "@aipilot/protocol";

export type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * A validated lesson request from URL params, or null.
 *
 * Null covers both "no params at all" (a plain visit to `/`) and "params that failed validation"
 * (a hand-typed `?level=bogus`). Both mean the same thing to the shell — show the launcher — so a
 * malformed URL can never 500 or start a lesson on unvalidated input. Only `/classroom` validated
 * before this; `/` accepted nothing and therefore checked nothing.
 *
 * `lang` comes through the same schema as the rest, which means an ABSENT one takes the schema's
 * `en` default while an INVALID one fails the parse and lands on the launcher with everything
 * else. Both are safe, and deliberately so: nothing unvalidated can reach `<html lang>`.
 */
export interface LessonParams {
  topic: string;
  level: Level;
  lang: LangCode;
  style: StyleChoice;
}

export function parseLessonParams(params: SearchParams): LessonParams | null {
  if (firstValue(params.topic) === undefined) return null;

  const request = CreateLessonRequestSchema.safeParse({
    topic: firstValue(params.topic),
    level: firstValue(params.level),
    lang: firstValue(params.lang),
    style: firstValue(params.style),
  });

  return request.success
    ? {
        topic: request.data.topic,
        level: request.data.level,
        lang: request.data.lang,
        style: request.data.style,
      }
    : null;
}
