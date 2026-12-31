import type { LessonEvent } from "@aipilot/protocol";

export interface Logger {
  warn(context: Record<string, unknown>, message: string): void;
  /** The per-lesson timing record is written at info; pino and the test doubles both have it. */
  info(context: Record<string, unknown>, message: string): void;
}

/** Runs at most `limit` tasks at once, starting them in call order. */
export function createLimiter(limit: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const release = () => {
    active -= 1;
    queue.shift()?.();
  };
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= limit) await new Promise<void>((resolve) => queue.push(resolve));
    active += 1;
    try {
      return await task();
    } finally {
      release();
    }
  };
}

/** Yields each promised event as soon as it settles, in completion order. */
export async function* inCompletionOrder(
  pending: Array<Promise<LessonEvent>>,
): AsyncGenerator<LessonEvent> {
  const remaining = new Map(
    pending.map((promise, key) => [key, promise.then((event) => ({ key, event }))]),
  );
  while (remaining.size > 0) {
    const { key, event } = await Promise.race(remaining.values());
    remaining.delete(key);
    yield event;
  }
}
