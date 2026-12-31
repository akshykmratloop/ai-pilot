import { strings, type ErrorCode, type LangCode, type LessonEvent } from "@aipilot/protocol";
import { LlmError, ProviderUnavailableError } from "../providers/llm/errors";
import { LessonNotFoundError } from "./lessonStore";

export function errorCodeFor(error: unknown): ErrorCode {
  if (error instanceof ProviderUnavailableError) return "provider_unavailable";
  if (error instanceof LessonNotFoundError) return "lesson_not_found";
  if (error instanceof LlmError) return "upstream_error";
  return "internal_error";
}

/**
 * The one error event every stream ends with on failure.
 *
 * `lang` is required rather than defaulted, deliberately: this is the last thing a student hears,
 * and a default would let a new call site ship English into a Hindi lesson silently. Every caller
 * has the language in hand — from the request on the create route, from the stored lesson on the
 * others.
 *
 * `message` still wins when given, because the only thing that passes one is the moderation
 * verdict's own reason, which the model already wrote in the lesson's language.
 */
export function errorEvent(code: ErrorCode, lang: LangCode, message?: string): LessonEvent {
  return { type: "error", code, message: message ?? strings(lang).api.kidSafe[code] };
}
