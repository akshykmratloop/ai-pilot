import { z } from "zod";
import { LlmError, UpstreamError } from "./errors";

/**
 * Why a call failed, in domain terms. Only `transient` kinds are worth retrying.
 * A schema, not a bare union, so drift between this and the metrics record is a
 * compile error rather than a column that quietly stops matching.
 */
export const FailureKindSchema = z.enum([
  "rate_limited",
  "overloaded",
  "upstream_5xx",
  "timeout",
  "transport",
  "invalid_output",
  "permanent",
]);
export type FailureKind = z.infer<typeof FailureKindSchema>;

const TRANSIENT: ReadonlySet<FailureKind> = new Set<FailureKind>([
  "rate_limited",
  "overloaded",
  "upstream_5xx",
  "timeout",
  "transport",
]);

const TIMEOUT_NAMES = new Set(["APIConnectionTimeoutError", "TimeoutError", "AbortError"]);
const TRANSPORT_NAMES = new Set(["APIConnectionError", "FetchError", "TypeError"]);

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : "";
}

/** Classifies an error (or its `cause`, since the provider wraps vendor errors in UpstreamError). */
export function classifyFailure(error: unknown): FailureKind {
  const subject = error instanceof UpstreamError && error.cause !== undefined ? error.cause : error;
  const status = statusOf(subject);
  if (status === 429) return "rate_limited";
  if (status === 529) return "overloaded";
  if (status !== undefined && status >= 500) return "upstream_5xx";
  if (status !== undefined && status >= 400) return "permanent";
  const name = nameOf(subject);
  if (TIMEOUT_NAMES.has(name)) return "timeout";
  if (TRANSPORT_NAMES.has(name)) return "transport";
  if (subject instanceof LlmError && subject.code === "invalid_model_output") {
    return "invalid_output";
  }
  return error instanceof UpstreamError ? "transport" : "permanent";
}

export function isTransient(error: unknown): boolean {
  return TRANSIENT.has(classifyFailure(error));
}

/**
 * What the task is told about its own attempt. `withRetry` used to call `task()` with no
 * arguments, which made "ask a different model on the last attempt" inexpressible from the
 * caller — there was nothing to tell it which attempt it was on.
 *
 * Zero-argument tasks still compile: a `() => Promise<T>` is assignable here.
 */
export interface RetryAttemptInfo {
  /** 0 for the first call, then one per retry. The fallback hop is the highest. */
  attempt: number;
  /** Why the previous attempt failed; null on the first. */
  lastKind: FailureKind | null;
  /** This is the one extra attempt past the retries — ask a different model. */
  isFallback: boolean;
}

export interface RetryOptions {
  /** Retries after the first attempt. One is enough: the planner call is already slow. */
  attempts?: number;
  /**
   * Appends ONE extra attempt after `attempts` are spent, flagged `isFallback`, and only
   * when the last failure was transient.
   *
   * It has to be an extra attempt rather than a relabelled last one. With the registry's
   * default of one retry, the final attempt IS the same-model retry, so marking that one
   * would REPLACE §3.3's retry with the fallback instead of following it. The resulting
   * count is primary + N same-model retries + 1 fallback = N + 2 attempts, and therefore
   * N + 2 metering records.
   */
  fallbackAttempt?: boolean;
  /**
   * Re-ask once when the model returns output that fails schema validation. This was the
   * measured cause of 2 of 9 dead lessons, which surfaced as `upstream_error` because
   * `errorCodeFor` folds every LlmError into that one code.
   */
  retryInvalidOutput?: boolean;
  baseDelayMs?: number;
  /** Deterministic in tests; real callers get jitter. */
  jitter?: (base: number) => number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (info: {
    attempt: number;
    kind: FailureKind;
    delayMs: number;
    isFallback: boolean;
  }) => void;
  signal?: AbortSignal;
}

const DEFAULT_BASE_DELAY_MS = 400;

function defaultJitter(base: number): number {
  return Math.round(base * (0.7 + Math.random() * 0.6));
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `task`, retrying only transient upstream failures with exponential backoff, then
 * optionally once more against a different model (`fallbackAttempt`).
 * A dead lesson was the measured cost of having no retry here at all.
 */
export async function withRetry<T>(
  task: (info: RetryAttemptInfo) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = options.attempts ?? 1;
  const extra = options.fallbackAttempt === true ? 1 : 0;
  const base = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const jitter = options.jitter ?? defaultJitter;
  const sleep = options.sleep ?? defaultSleep;

  const retryable = (kind: FailureKind) =>
    TRANSIENT.has(kind) || (kind === "invalid_output" && options.retryInvalidOutput === true);

  let lastKind: FailureKind | null = null;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await task({ attempt, lastKind, isFallback: attempt > attempts });
    } catch (error) {
      const kind = classifyFailure(error);
      lastKind = kind;
      const exhausted = attempt >= attempts + extra;
      if (exhausted || !retryable(kind) || options.signal?.aborted) throw error;
      const nextIsFallback = attempt + 1 > attempts;
      // A different model will not fix output that failed a schema — it is the same prompt
      // and the same contract — so the hop is for upstream trouble only.
      if (nextIsFallback && !TRANSIENT.has(kind)) throw error;
      // NO BACKOFF before the fallback hop. The delay exists to let a transient condition on
      // the endpoint that just failed clear; a different model is a different endpoint, so
      // there is nothing to wait for, and a lesson is latency-critical.
      const delayMs = nextIsFallback ? 0 : jitter(base * 2 ** attempt);
      options.onRetry?.({ attempt: attempt + 1, kind, delayMs, isFallback: nextIsFallback });
      if (delayMs > 0) await sleep(delayMs);
    }
  }
}
