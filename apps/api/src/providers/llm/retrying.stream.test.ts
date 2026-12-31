import { describe, expect, it } from "vitest";
import { UpstreamError } from "./errors";
import { RetryingLlmProvider } from "./retrying";
import { apiError, drain, stub, textRequest } from "./retrying.testkit";

/**
 * The stream half of the retry policy. Split from `retrying.test.ts` to keep both files
 * inside the 200-line rule; the shared doubles live in `retrying.testkit.ts`.
 */
describe("RetryingLlmProvider.stream", () => {
  it("retries a transient failure that happens before the first delta", async () => {
    let attempts = 0;
    const stream = (): AsyncIterable<string> => {
      attempts += 1;
      const failing = attempts === 1;
      return (async function* () {
        if (failing) throw new UpstreamError("stub", "boom", apiError(529));
        yield "drew ";
        yield "it";
      })();
    };
    const provider = new RetryingLlmProvider(stub({ stream }), { baseDelayMs: 0 });

    expect(await drain(provider.stream(textRequest))).toEqual(["drew ", "it"]);
    expect(attempts).toBe(2);
  });

  /**
   * The rule this decorator exists to enforce for streams. A retry after output has
   * reached the consumer would repeat text the consumer already acted on, so the drain
   * sits outside the retry and a late failure is final even though 529 is transient.
   */
  it("does NOT retry a transient failure once a delta has been delivered", async () => {
    let attempts = 0;
    const stream = (): AsyncIterable<string> => {
      attempts += 1;
      return (async function* () {
        yield "half ";
        throw new UpstreamError("stub", "died mid-stream", apiError(529));
      })();
    };
    const provider = new RetryingLlmProvider(stub({ stream }), { baseDelayMs: 0 });

    await expect(drain(provider.stream(textRequest))).rejects.toThrow(UpstreamError);
    expect(attempts).toBe(1);
  });

  it("stops when the request is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    let attempts = 0;
    // An iterator rather than a generator that only throws: a `yield`-less generator trips
    // `require-yield`, and this repo allows no `eslint-disable` to silence it.
    const stream = (): AsyncIterable<string> => {
      attempts += 1;
      const fail = () => Promise.reject(new UpstreamError("stub", "boom", apiError(529)));
      return { [Symbol.asyncIterator]: () => ({ next: fail }) };
    };
    const provider = new RetryingLlmProvider(stub({ stream }), { baseDelayMs: 0 });

    await expect(
      drain(provider.stream({ ...textRequest, signal: controller.signal })),
    ).rejects.toThrow(UpstreamError);
    expect(attempts).toBe(1);
  });

  it("closes an abandoned attempt's iterator instead of leaking it", async () => {
    const returned: number[] = [];
    let attempts = 0;
    const stream = (): AsyncIterable<string> => {
      const id = (attempts += 1);
      const failing = id === 1;
      return {
        [Symbol.asyncIterator]: () => ({
          next: () =>
            failing
              ? Promise.reject(new UpstreamError("stub", "boom", apiError(529)))
              : Promise.resolve({ value: "ok", done: false }),
          return: () => {
            returned.push(id);
            return Promise.resolve({ value: undefined, done: true as const });
          },
        }),
      };
    };
    const provider = new RetryingLlmProvider(stub({ stream }), { baseDelayMs: 0 });

    const iterator = provider.stream(textRequest)[Symbol.asyncIterator]();
    expect(await iterator.next()).toEqual({ value: "ok", done: false });
    expect(returned).toEqual([1]);
  });
});
