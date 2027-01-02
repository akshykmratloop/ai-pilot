import type { LangCode } from "@aipilot/protocol";
import type { StructuredRequest, TextRequest } from "../base";
import { CANNED_LESSONS } from "./cannedLesson";

/**
 * Canned, schema-valid answers so `LLM_PROVIDER=fake` can actually serve a lesson.
 *
 * Without this the registry built a bare `FakeLlmProvider`, whose default responder returns `{}` —
 * which no schema accepts, so every lesson died with `upstream_error` after a wasted re-ask. A fake
 * provider that cannot teach a lesson is not a usable fake: it is only a stand-in for "no
 * credentials".
 *
 * The answers themselves live in `cannedLesson.ts`, one set per language, built by shared
 * functions. This file is the selection: which set, and which answer within it.
 *
 * **The language is passed in, never sniffed.** It is resolved once at the composition root
 * (`main.ts` via `LlmProviderOptions.languageOf`) and handed to both responders by one adapter in
 * `registry.ts`. Two things follow, and both are deliberate: these stay pure functions of their
 * arguments, which is what makes them testable without constructing a prompt; and a provider never
 * reaches into the teacher's prompt internals, which would have been this repo's first
 * `providers/** -> services/**` import.
 *
 * **English is the default, and that matters.** Every caller that supplies no resolver — every unit
 * test, and the bench — gets English, which is the path the bench measures.
 */

/** The one answer with no language axis: see `cannedStructured` for why that is safe. */
const MODERATION_VERDICT = { allowed: true, reason: "Fine for class." };

export class UnknownFakeSchemaError extends Error {
  constructor(readonly schemaName: string) {
    super(`The fake provider has no canned answer for "${schemaName}"`);
    this.name = "UnknownFakeSchemaError";
  }
}

function responsesFor(lang: LangCode): Readonly<Record<string, unknown>> {
  const lesson = CANNED_LESSONS[lang];
  return {
    moderation_verdict: MODERATION_VERDICT,
    lesson_opener: lesson.opener,
    lesson_step_retry: lesson.retriedStep,
    lesson_reduced_plan: lesson.reducedPlan,
    teacher_answer: lesson.tutorAnswer,
  };
}

/**
 * Throws on an unknown schema rather than returning `{}` and failing validation later.
 *
 * **The opener comes through here, not through `cannedText`** — it is a `generateStructured` call
 * (`services/teacher/opener.ts`) — so leaving this path English would have made step 0 of every
 * Hindi class read "First we look at the whole thing", and a "the step already taught was left
 * alone" assertion would then pass because both sides were English. That is the exact shape of
 * vacuous pass this language axis exists to prevent.
 *
 * `moderation_verdict` is the one answer with no language axis, and the reason is narrower than
 * "nobody reads it": on a rejection the verdict's `reason` IS the student-facing text, because
 * `errorEvent(code, lang, message?)` returns `message ?? kidSafe[code]` and `lessonService` passes
 * the reason as that message. It is safe here only because this fake always allows, so its reason
 * never reaches a student.
 */
export function cannedStructured(
  request: StructuredRequest<unknown>,
  lang: LangCode = "en",
): unknown {
  const response = responsesFor(lang)[request.schemaName];
  if (response === undefined) throw new UnknownFakeSchemaError(request.schemaName);
  return response;
}

/**
 * TIER-AWARE, and it has to be: the planner is a streamed NDJSON call and every other text call
 * draws a picture. A single fixed answer would have made every fake lesson fall to the reduced plan
 * — and the bench would then have measured that instead of the real path, quietly, while reporting
 * a number.
 */
export function cannedText(request: TextRequest, lang: LangCode = "en"): string {
  const lesson = CANNED_LESSONS[lang];
  if (request.tier === "planner") return lesson.planNdjson;
  /* `scene` is its own tier precisely so this switch is possible from the request alone. Answering
     a scene call with the HTML fixture would have made a `VISUAL_FORMAT=scene` run fail in
     `sceneLint` — zero drawn lines — which reads as a producer defect rather than a fake that was
     never taught the new format. */
  return request.tier === "scene" ? lesson.scene : lesson.svg;
}
