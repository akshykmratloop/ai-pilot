import { describe, expect, it, vi } from "vitest";
import { InvalidModelOutputError, UpstreamError } from "./errors";
import { classifyFailure, isTransient, withRetry } from "./retry";

/** Mirrors how the Anthropic SDK surfaces HTTP failures: an Error carrying `status`. */
function apiError(status: number, name = "APIError"): Error {
  const error = new Error(`HTTP ${status}`);
  error.name = name;
  return Object.assign(error, { status });
}

const wrapped = (cause: unknown) => new UpstreamError("anthropic", "Anthropic failed", cause);
const never = () => Promise.resolve();

describe("classifyFailure", () => {
  it.each([
    ["rate limit", 429, "rate_limited"],
    ["overloaded", 529, "overloaded"],
    ["server error", 503, "upstream_5xx"],
    ["bad request", 400, "permanent"],
    ["not found", 404, "permanent"],
  ])("classifies a %s", (_name, status, expected) => {
    expect(classifyFailure(wrapped(apiError(status)))).toBe(expected);
    expect(classifyFailure(apiError(status))).toBe(expected);
  });

  it.each([
    ["APIConnectionTimeoutError", "timeout"],
    ["APIConnectionError", "transport"],
  ])("classifies %s by name", (name, expected) => {
    expect(classifyFailure(wrapped(apiError(0, name)))).toBe(expected);
  });

  it("classifies bad model output as its own kind, not a transport failure", () => {
    expect(classifyFailure(new InvalidModelOutputError("anthropic", "schema"))).toBe(
      "invalid_output",
    );
  });

  it("marks only transient kinds as retryable by default", () => {
    expect(isTransient(wrapped(apiError(529)))).toBe(true);
    expect(isTransient(wrapped(apiError(400)))).toBe(false);
    expect(isTransient(new InvalidModelOutputError("anthropic", "schema"))).toBe(false);
  });

  it("re-asks for bad output only when the caller opts in", async () => {
    const bad = () => Promise.reject(new InvalidModelOutputError("anthropic", "schema"));
    await expect(withRetry(bad, { sleep: never })).rejects.toThrow(InvalidModelOutputError);

    const task = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new InvalidModelOutputError("anthropic", "schema"))
      .mockResolvedValue("plan");
    await expect(withRetry(task, { sleep: never, retryInvalidOutput: true })).resolves.toBe("plan");
    expect(task).toHaveBeenCalledTimes(2);
  });
});

describe("withRetry", () => {
  it("returns the first successful result without sleeping", async () => {
    const sleep = vi.fn(never);
    await expect(withRetry(() => Promise.resolve("ok"), { sleep })).resolves.toBe("ok");
    expect(sleep).not.toHaveBeenCalled();
  });

  it("retries a 529 once and succeeds", async () => {
    const task = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(wrapped(apiError(529)))
      .mockResolvedValue("plan");
    const onRetry = vi.fn();
    await expect(withRetry(task, { sleep: never, jitter: (base) => base, onRetry })).resolves.toBe(
      "plan",
    );
    expect(task).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledWith({
      attempt: 1,
      kind: "overloaded",
      delayMs: 400,
      isFallback: false,
    });
  });

  it("does not retry a permanent failure", async () => {
    const task = vi.fn<() => Promise<never>>().mockRejectedValue(wrapped(apiError(400)));
    await expect(withRetry(task, { sleep: never })).rejects.toThrow(UpstreamError);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it("gives up after the configured attempts and rethrows the last error", async () => {
    const task = vi.fn<() => Promise<never>>().mockRejectedValue(wrapped(apiError(503)));
    await expect(withRetry(task, { attempts: 2, sleep: never })).rejects.toThrow(UpstreamError);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it("backs off exponentially", async () => {
    const delays: number[] = [];
    const task = vi.fn<() => Promise<never>>().mockRejectedValue(wrapped(apiError(429)));
    await expect(
      withRetry(task, {
        attempts: 3,
        jitter: (base) => base,
        sleep: (ms) => {
          delays.push(ms);
          return Promise.resolve();
        },
      }),
    ).rejects.toThrow();
    expect(delays).toEqual([400, 800, 1600]);
  });

  it("stops retrying once the caller aborts", async () => {
    const controller = new AbortController();
    const task = vi.fn<() => Promise<never>>().mockImplementation(() => {
      controller.abort();
      return Promise.reject(wrapped(apiError(529)));
    });
    await expect(withRetry(task, { sleep: never, signal: controller.signal })).rejects.toThrow();
    expect(task).toHaveBeenCalledTimes(1);
  });
});
