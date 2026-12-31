import type { StructuredRequest, TextRequest } from "../base";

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

/**
 * `index` is carried because the planner's NDJSON lines carry one; the server renumbers
 * whatever arrives. Starting at index 1, not 0: step 0 belongs to the opener, and the
 * planner is prompted to write only what follows it. Starting at 0 would make the fake rely
 * on the server's suppression rule to clean up after it, which is not what a
 * correctly-prompted planner does.
 */
const beat = (title: string, caption: string) => ({
  title,
  narration: `${title}. ${NOTE}`,
  caption,
  visualBrief: `A simple labelled diagram for "${title}".`,
  visualKind: "svg" as const,
});

const step = (index: number, title: string, caption: string) => ({
  index,
  ...beat(title, caption),
});

const PLAN_HEADER = { title: "A placeholder class", summary: NOTE };

const PLAN_STEPS = [
  step(1, "Then we look at one part", "One part"),
  step(2, "Then we put it back together", "Back together"),
];

/**
 * The planner's wire format: one JSON object per line, header first.
 *
 * Built from the same objects the structured answers use, so the fake cannot say one thing
 * through a stream and another through a call.
 */
export const CANNED_PLAN_NDJSON = [PLAN_HEADER, ...PLAN_STEPS]
  .map((line) => JSON.stringify(line))
  .join("\n");

/** The opener's own answer: one step, with no index — the server owns that. */
const LESSON_OPENER = beat("First we look at the whole thing", "The whole thing");

/** Without an index, exactly as `StepRetryOutputSchema` and the reduced plan ask for it. */
const RETRIED_STEP = beat("Then we look again", "Look again");

const RESPONSES: Readonly<Record<string, unknown>> = {
  moderation_verdict: { allowed: true, reason: "Fine for class." },
  lesson_opener: LESSON_OPENER,
  lesson_step_retry: RETRIED_STEP,
  lesson_reduced_plan: { ...PLAN_HEADER, steps: [RETRIED_STEP] },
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

/**
 * TIER-AWARE, and it has to be: the planner is a streamed NDJSON call and every other text
 * call draws a picture. A single fixed answer would have made every fake lesson fall to the
 * reduced plan — and the bench would then have measured that instead of the real path,
 * quietly, while reporting a number.
 */
export function cannedText(request: TextRequest): string {
  return request.tier === "planner" ? CANNED_PLAN_NDJSON : CANNED_SVG;
}
