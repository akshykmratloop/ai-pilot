import type { StructuredRequest } from "../base";

/**
 * Canned, schema-valid answers so `LLM_PROVIDER=fake` can actually serve a lesson.
 *
 * Without this the registry built a bare `FakeLlmProvider`, whose default responder
 * returns `{}` — which no schema accepts, so every lesson died with `upstream_error`
 * after a wasted re-ask. A fake provider that cannot teach a lesson is not a usable
 * fake: it is only a stand-in for "no credentials".
 *
 * This is NOT a model. The text is fixed, says so, and is never varied by topic: a
 * plausible-looking generated answer here would be indistinguishable from a real one in a
 * measurement table, which is exactly what the harness must not allow.
 */

const NOTE = "This is placeholder text from the fake provider, not a real lesson.";

// `index` is carried even though `planLesson` renumbers the steps it receives: the schema
// the fake is validated against is the planner's own output schema, which requires it.
const step = (index: number, title: string, caption: string) => ({
  index,
  title,
  narration: `${title}. ${NOTE}`,
  caption,
  visualBrief: `A simple labelled diagram for "${title}".`,
  visualKind: "svg" as const,
});

/**
 * Starts at index 1, not 0: step 0 belongs to the opener, and the planner is prompted to
 * write only what follows it. Starting at 0 would make the fake rely on the server's
 * suppression rule to clean up after it, which is not what a correctly-prompted planner does.
 */
const LESSON_PLAN = {
  title: "A placeholder class",
  summary: NOTE,
  steps: [
    step(1, "Then we look at one part", "One part"),
    step(2, "Then we put it back together", "Back together"),
  ],
};

/** The opener's own answer: one step, with no index — the server owns that. */
const LESSON_OPENER = {
  title: "First we look at the whole thing",
  narration: `First we look at the whole thing. ${NOTE}`,
  caption: "The whole thing",
  visualBrief: 'A simple labelled diagram for "the whole thing".',
  visualKind: "svg" as const,
};

const RESPONSES: Readonly<Record<string, unknown>> = {
  moderation_verdict: { allowed: true, reason: "Fine for class." },
  lesson_opener: LESSON_OPENER,
  lesson_plan: LESSON_PLAN,
  teacher_answer: { narration: NOTE, caption: "Placeholder", newVisual: null },
};

/** A small, lint-clean picture with no network reference of any kind. */
export const CANNED_SVG =
  "<svg viewBox='0 0 160 100' width='100%' height='100%'>" +
  "<circle cx='80' cy='50' r='30' fill='none' stroke='var(--chalk)' stroke-width='2'/>" +
  "<text x='80' y='92' fill='var(--chalk)' font-size='8' text-anchor='middle'>placeholder</text>" +
  "</svg>";

export class UnknownFakeSchemaError extends Error {
  constructor(readonly schemaName: string) {
    super(`The fake provider has no canned answer for "${schemaName}"`);
    this.name = "UnknownFakeSchemaError";
  }
}

/** Throws on an unknown schema rather than returning `{}` and failing validation later. */
export function cannedStructured(request: StructuredRequest<unknown>): unknown {
  const response = RESPONSES[request.schemaName];
  if (response === undefined) throw new UnknownFakeSchemaError(request.schemaName);
  return response;
}

/** Takes no request on purpose: the picture is fixed, and never varies by prompt or tier. */
export function cannedText(): string {
  return CANNED_SVG;
}
