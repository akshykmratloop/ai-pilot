import type { ErrorCode, LessonEvent } from "@aipilot/protocol";
import { LlmError, ProviderUnavailableError } from "../providers/llm/errors";
import { LessonNotFoundError } from "./lessonStore";

const KID_SAFE_MESSAGE: Record<ErrorCode, string> = {
  invalid_request: "That request was not valid.",
  rate_limited: "Too many requests right now. Please wait a moment and try again.",
  topic_not_allowed: "Let's pick a different topic that is great for class.",
  lesson_not_found: "That class has ended. Please start a new one.",
  provider_unavailable: "The teacher is not available right now. Please try again soon.",
  upstream_error: "The teacher had trouble thinking that through. Please try again.",
  internal_error: "Something went wrong on our side. Please try again.",
};

export function errorCodeFor(error: unknown): ErrorCode {
  if (error instanceof ProviderUnavailableError) return "provider_unavailable";
  if (error instanceof LessonNotFoundError) return "lesson_not_found";
  if (error instanceof LlmError) return "upstream_error";
  return "internal_error";
}

export function errorEvent(code: ErrorCode, message?: string): LessonEvent {
  return { type: "error", code, message: message ?? KID_SAFE_MESSAGE[code] };
}
