import type { LlmProvider, TextStream } from "./base";
import { ProviderUnavailableError } from "./errors";

/** Registered in place of a vendor whose credentials are missing. */
export class UnavailableLlmProvider implements LlmProvider {
  constructor(
    readonly name: string,
    private readonly reason: string,
  ) {}

  isAvailable(): boolean {
    return false;
  }

  generateText(): Promise<string> {
    return Promise.reject(new ProviderUnavailableError(this.name, this.reason));
  }

  generateStructured<T>(): Promise<T> {
    return Promise.reject(new ProviderUnavailableError(this.name, this.reason));
  }

  /**
   * The refusal arrives on the first `next()`, not at the call site: `stream()` returns an
   * iterable rather than a promise, so a synchronous throw would land in a different place
   * from the rejections above and callers would need two ways to catch one missing key.
   *
   * An iterator rather than an `async *` that only throws, because a generator with no
   * `yield` trips `require-yield`, and this repo allows no `eslint-disable` to paper over it.
   */
  stream(): TextStream {
    const reject = () => Promise.reject(new ProviderUnavailableError(this.name, this.reason));
    return { [Symbol.asyncIterator]: () => ({ next: reject }) };
  }
}
