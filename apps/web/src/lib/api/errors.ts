import type { ErrorCode } from "@aipilot/protocol";
import { z } from "zod";

/** RFC 7807 problem+json structure */
export const ProblemDetailSchema = z.object({
  type: z.string().optional(),
  title: z.string().optional(),
  status: z.number().int().optional(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  message: z.string().optional(),
  errors: z.unknown().optional(),
});
export type ProblemDetail = z.infer<typeof ProblemDetailSchema>;

/**
 * Typed HTTP error. Wraps RFC 7807 problem+json responses.
 * - `status`: HTTP status code
 * - `problem`: parsed problem detail (or partial if body was not JSON)
 * - `retryAfterSeconds`: parsed from Retry-After header if present (429, 503)
 */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetail;
  readonly retryAfterSeconds?: number;

  constructor(status: number, problem: ProblemDetail, retryAfterSeconds?: number) {
    const message = problem.detail ?? problem.message ?? problem.title ?? `HTTP ${status}`;
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Errors from SSE frame parsing (malformed JSON, schema mismatch). */
export class StreamProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StreamProtocolError";
  }
}

/** Network or fetch errors (connection, timeout, DNS). */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}

/**
 * Parse `Retry-After` header (seconds only, capped at 1 hour).
 */
function parseRetryAfter(response: Response): number | undefined {
  const value = response.headers?.get("Retry-After")?.trim() ?? "";
  return /^\d+$/.test(value) ? Math.min(Number(value), 3600) : undefined;
}

/**
 * Convert an HTTP error response to ApiError.
 * - Attempts to parse response body as JSON (RFC 7807).
 * - Tolerates non-JSON bodies; creates a minimal ProblemDetail.
 * - Extracts Retry-After header for 429/503 responses.
 */
export async function toApiError(response: Response): Promise<ApiError> {
  let problem: ProblemDetail = { status: response.status };

  try {
    const data = (await response.json()) as unknown;
    const parsed = ProblemDetailSchema.safeParse(data);
    if (parsed.success) {
      problem = { status: response.status, ...parsed.data };
    }
  } catch {
    // Non-JSON body; use minimal default
  }

  return new ApiError(response.status, problem, parseRetryAfter(response));
}

const GENERIC_MESSAGE = "Something went wrong. Try again.";

/** Kid-safe message for any failure from the API client. */
export function userMessageFor(error: unknown): string {
  if (error instanceof NetworkError) return "Check your internet connection and try again.";
  if (!(error instanceof ApiError)) return GENERIC_MESSAGE;

  const { status, retryAfterSeconds } = error;
  if (status === 400) return "That request wasn't valid. Please try again.";
  if (status === 404) return "The lesson has ended. Start a new one!";
  if (status === 429) {
    return retryAfterSeconds
      ? `The teacher is busy. Try again in ${retryAfterSeconds} seconds.`
      : "The teacher is busy. Try again in a moment.";
  }
  if (status === 503) return "The teacher is unavailable. Try again later.";
  return GENERIC_MESSAGE;
}

/** Maps a failure that happened before any stream event arrived onto the protocol's error codes. */
export function errorCodeFor(error: unknown): ErrorCode {
  if (error instanceof NetworkError) return "provider_unavailable";
  if (!(error instanceof ApiError)) return "internal_error";
  switch (error.status) {
    case 400:
      return "invalid_request";
    case 404:
      return "lesson_not_found";
    case 429:
      return "rate_limited";
    case 503:
      return "provider_unavailable";
    default:
      return error.status >= 500 ? "upstream_error" : "internal_error";
  }
}
