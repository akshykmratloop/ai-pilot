import { describe, expect, it } from "vitest";
import type { ModelAttempt, TextRequest } from "./base";
import { UpstreamError } from "./errors";
import { FALLBACK_MESSAGE, RETRYING_LOG, RetryingLlmProvider } from "./retrying";
import {
  apiError,
  asStructured,
  drain,
  stub,
  structuredRequest,
  textRequest,
} from "./retrying.testkit";

/**
 * What the decorator asks the VENDOR for on the extra attempt. The value is a domain word,
 * never a model id — the vendor resolves it inside its own folder, which is what lets a core
 * decorator drive a model switch without breaking the seam rule.
 */

const overloaded = () => new UpstreamError("stub", "boom", apiError(529));

interface Seen {
  attempts: Array<ModelAttempt | undefined>;
  lines: Array<{ context: Record<string, unknown>; message: string }>;
}

function alwaysFailing(): Seen & { provider: RetryingLlmProvider } {
  const attempts: Array<ModelAttempt | undefined> = [];
  const lines: Array<{ context: Record<string, unknown>; message: string }> = [];
  const record = (request: TextRequest) => {
    attempts.push(request.attempt);
    throw overloaded();
  };
  const provider = new RetryingLlmProvider(
    stub({
      generateText: (request) => Promise.resolve(record(request)),
      generateStructured: asStructured(() => Promise.reject(overloaded())),
      stream: () => {
        throw overloaded();
      },
    }),
    { baseDelayMs: 0, log: { warn: (context, message) => void lines.push({ context, message }) } },
  );
  return { attempts, lines, provider };
}

describe("RetryingLlmProvider fallback hop", () => {
  it("asks for the fallback model on the last attempt and the primary before it", async () => {
    const { attempts, provider } = alwaysFailing();
    await expect(provider.generateText(textRequest)).rejects.toThrow(UpstreamError);

    expect(attempts).toEqual([undefined, undefined, "fallback"]);
  });

  it("logs the hop under its own message, not as another retry", async () => {
    const { lines, provider } = alwaysFailing();
    await expect(provider.generateText(textRequest)).rejects.toThrow(UpstreamError);

    expect(lines.map((line) => line.message)).toEqual([RETRYING_LOG, FALLBACK_MESSAGE]);
    expect(lines.at(-1)?.context).toMatchObject({ isFallback: true, delayMs: 0 });
  });

  it("carries the request's own fields through unchanged", async () => {
    const seen: TextRequest[] = [];
    const provider = new RetryingLlmProvider(
      stub({
        generateText: (request) => {
          seen.push(request);
          return seen.length < 3 ? Promise.reject(overloaded()) : Promise.resolve("text");
        },
      }),
      { baseDelayMs: 0 },
    );
    await expect(provider.generateText({ ...textRequest, reasoning: "none" })).resolves.toBe(
      "text",
    );

    expect(seen.at(-1)).toMatchObject({ tier: "visual", reasoning: "none", attempt: "fallback" });
  });

  it("hops for a structured call too", async () => {
    let calls = 0;
    const provider = new RetryingLlmProvider(
      stub({
        generateStructured: asStructured(() => {
          calls += 1;
          return calls < 3 ? Promise.reject(overloaded()) : Promise.resolve({ title: "plan" });
        }),
      }),
      { baseDelayMs: 0 },
    );
    await expect(provider.generateStructured(structuredRequest)).resolves.toEqual({
      title: "plan",
    });
    expect(calls).toBe(3);
  });

  /**
   * Same rule as every other retry of a stream: a second model is tried only while nothing
   * has been yielded. After the first delta the consumer has acted on output, so repeating
   * it under another model would be worse than failing — and because the hop rides the one
   * retry loop, `retrying.stream.test.ts`'s "not retried after a delta" case covers it too.
   */
  it("hops a stream that failed before its first delta", async () => {
    const attempts: Array<ModelAttempt | undefined> = [];
    const provider = new RetryingLlmProvider(
      stub({
        stream: (request) => {
          attempts.push(request.attempt);
          if (attempts.length < 3) throw overloaded();
          return (async function* () {
            yield "drawn";
          })();
        },
      }),
      { baseDelayMs: 0 },
    );

    await expect(drain(provider.stream(textRequest))).resolves.toEqual(["drawn"]);
    expect(attempts).toEqual([undefined, undefined, "fallback"]);
  });
});
