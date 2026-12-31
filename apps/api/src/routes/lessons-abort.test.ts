import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import type { LlmProvider, StructuredRequest, TextStream } from "../providers/llm/base";
import { LessonStore } from "../services/lessonStore";
import { startApp } from "../test/http";

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

function deferred(): Deferred {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Moderation passes; planning hangs until the request signal aborts. */
class HangingPlannerProvider implements LlmProvider {
  readonly name = "hanging";
  readonly planStarted = deferred();
  readonly planAborted = deferred();

  isAvailable(): boolean {
    return true;
  }

  async generateText(): Promise<string> {
    throw new Error("no text expected");
  }

  stream(): TextStream {
    const fail = () => Promise.reject(new Error("no stream expected"));
    return { [Symbol.asyncIterator]: () => ({ next: fail }) };
  }

  async generateStructured<T>(request: StructuredRequest<T>): Promise<T> {
    if (request.schemaName === "moderation_verdict") {
      return request.schema.parse({ allowed: true, reason: "Fine for class." });
    }
    this.planStarted.resolve();
    return new Promise<T>((_resolve, reject) => {
      request.signal?.addEventListener("abort", () => {
        this.planAborted.resolve();
        reject(new Error("aborted"));
      });
    });
  }
}

let closeApp: (() => Promise<void>) | undefined;

afterEach(async () => {
  await closeApp?.();
  closeApp = undefined;
});

describe("client disconnect", () => {
  it("aborts the in-flight model call when the student leaves", async () => {
    const llm = new HangingPlannerProvider();
    const app = await startApp({
      llm,
      store: new LessonStore(60_000),
      log: { warn: () => undefined, info: () => undefined },
      visualConcurrency: 2,
    });
    closeApp = () => app.close();
    await app.listen({ port: 0, host: "127.0.0.1" });
    const { port } = app.server.address() as AddressInfo;

    const controller = new AbortController();
    const request = fetch(`http://127.0.0.1:${port}/v1/lessons`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic: "Photosynthesis" }),
      signal: controller.signal,
    });
    const settled = request.catch(() => undefined);

    await llm.planStarted.promise;
    controller.abort();
    await settled;

    await expect(
      Promise.race([
        llm.planAborted.promise.then(() => "aborted"),
        new Promise((resolve) => setTimeout(() => resolve("timed out"), 2000)),
      ]),
    ).resolves.toBe("aborted");
  });
});
