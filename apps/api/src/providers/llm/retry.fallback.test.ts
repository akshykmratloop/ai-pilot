import { describe, expect, it, vi } from "vitest";
import { InvalidModelOutputError, UpstreamError } from "./errors";
import { withRetry, type RetryAttemptInfo } from "./retry";

/**
 * The one extra attempt past the retries (§3.3: retry → `MODEL_FALLBACK` once → reduced
 * plan). In its own file because `retry.test.ts` is already near the 200-line limit.
 */

function apiError(status: number): Error {
  const error = new Error(`HTTP ${status}`);
  error.name = "APIError";
  return Object.assign(error, { status });
}

const wrapped = (cause: unknown) => new UpstreamError("anthropic", "Anthropic failed", cause);
const never = () => Promise.resolve();

/** Records what each attempt was told, which is the whole point of the new task signature. */
function failing(times: number) {
  const seen: RetryAttemptInfo[] = [];
  const task = async (info: RetryAttemptInfo): Promise<string> => {
    seen.push(info);
    if (seen.length <= times) throw wrapped(apiError(529));
    return "plan";
  };
  return { seen, task };
}

const options = { sleep: never, jitter: (base: number) => base, fallbackAttempt: true };

describe("withRetry with a fallback attempt", () => {
  /**
   * Primary + N same-model retries + 1 fallback = N + 2 attempts, and therefore N + 2
   * metering records. At the registry's default of N = 1 that is §3.3's "one retry, then
   * fall back once" — not "the retry IS the fallback", which is what relabelling the last
   * attempt instead of appending one would have produced.
   */
  it("adds exactly one attempt, after the retries are spent", async () => {
    const { seen, task } = failing(99);
    await expect(withRetry(task, options)).rejects.toThrow(UpstreamError);

    expect(seen.map((info) => info.isFallback)).toEqual([false, false, true]);
  });

  it("does not fire when an earlier attempt succeeds", async () => {
    const { seen, task } = failing(1);
    await expect(withRetry(task, options)).resolves.toBe("plan");

    expect(seen).toHaveLength(2);
    expect(seen.every((info) => !info.isFallback)).toBe(true);
  });

  it("tells the fallback attempt why the last one failed", async () => {
    const { seen, task } = failing(99);
    await expect(withRetry(task, options)).rejects.toThrow(UpstreamError);

    expect(seen.map((info) => info.lastKind)).toEqual([null, "overloaded", "overloaded"]);
  });

  /**
   * A different model is a different endpoint, so there is no transient condition to wait
   * for — and a lesson is latency-critical. The retry before it still sleeps.
   */
  it("does not sleep before the fallback hop", async () => {
    const sleep = vi.fn(never);
    const { task } = failing(99);
    await expect(withRetry(task, { ...options, sleep })).rejects.toThrow(UpstreamError);

    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(400);
  });

  it("reports the hop to onRetry as its own kind of event", async () => {
    const onRetry = vi.fn();
    const { task } = failing(99);
    await expect(withRetry(task, { ...options, onRetry })).rejects.toThrow(UpstreamError);

    expect(onRetry).toHaveBeenNthCalledWith(1, {
      attempt: 1,
      kind: "overloaded",
      delayMs: 400,
      isFallback: false,
    });
    expect(onRetry).toHaveBeenNthCalledWith(2, {
      attempt: 2,
      kind: "overloaded",
      delayMs: 0,
      isFallback: true,
    });
  });

  it("never fires for a permanent failure", async () => {
    const task = vi.fn<() => Promise<never>>().mockRejectedValue(wrapped(apiError(400)));
    await expect(withRetry(task, options)).rejects.toThrow(UpstreamError);

    expect(task).toHaveBeenCalledTimes(1);
  });

  /**
   * Output that failed a schema is the same prompt against the same contract, so a second
   * model is not a remedy — it is one more paid call for the same answer. The same-model
   * re-ask still happens when the caller asked for it.
   */
  it("never fires for bad model output, even when the re-ask is enabled", async () => {
    const task = vi
      .fn<() => Promise<never>>()
      .mockRejectedValue(new InvalidModelOutputError("anthropic", "schema"));
    await expect(withRetry(task, { ...options, retryInvalidOutput: true })).rejects.toThrow(
      InvalidModelOutputError,
    );

    expect(task).toHaveBeenCalledTimes(2);
  });

  it("is off unless the caller asks for it", async () => {
    const { seen, task } = failing(99);
    await expect(withRetry(task, { sleep: never })).rejects.toThrow(UpstreamError);

    expect(seen).toHaveLength(2);
  });
});
