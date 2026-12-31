import { CreateLessonRequestSchema, type Level } from "@aipilot/protocol";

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
 */
export function parseLessonParams(params: SearchParams): { topic: string; level: Level } | null {
  if (firstValue(params.topic) === undefined) return null;

  const request = CreateLessonRequestSchema.safeParse({
    topic: firstValue(params.topic),
    level: firstValue(params.level),
  });

  return request.success ? { topic: request.data.topic, level: request.data.level } : null;
}
