import { mkdir, rename, rm, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { BoardItem } from "@aipilot/protocol";
import type { LessonPersistence, StoreLogger } from "./lessonStore";
import { loadLessons } from "./lessonStoreLoad";
import { RECORD_FILE, type StoredRecord } from "./lessonStoreRecord";

export { RECORD_FILE };

/**
 * The lesson store on disk (task 1.12, commit 2, requirement K8).
 *
 * **One directory per lesson, one file per picture.** `<dir>/<lessonId>/record.json` holds the
 * plan, level, language, style, history and the ORDERED `itemIds`; `<dir>/<lessonId>/<visualId>.json`
 * holds one picture each. That layout is the whole performance argument: a picture is capped at
 * `MAX_VISUAL_HTML_CHARS` (120,000), so no write is ever larger than ~120 KB, where a single
 * whole-record file would have been rewritten at up to ~1.4 MB for every new picture while a
 * class is being taught.
 *
 * **Writes are asynchronous, behind a per-id queue.** The store's API stays synchronous — it
 * enqueues and returns — because none of its callers can wait: they are inside an SSE generator
 * serving a live class. `drain()` is what answers "fire and forget loses the last write on exit",
 * and the shutdown handler awaits it after `app.close()`.
 *
 * **Nothing here ever throws at a caller.** A failed write costs the copy on disk and nothing
 * else: the class is in memory and the student is in the middle of it. That matters concretely on
 * this machine, where a synced folder can fail `rename` with `EPERM` under a sync or AV lock —
 * which is why the README recommends a path outside one.
 *
 * **What is written is student-derived** (the topic is the student's own words), which is why
 * `LESSON_STORE_PATH` has no default and the directory is gitignored. Nothing secret is written:
 * the store holds no key, token or header.
 */

/**
 * One chain of writes per lesson, so two writes for the same class never interleave and a remove
 * can never overtake a write that is already in flight and resurrect a deleted directory.
 */
class WriteQueue {
  private readonly tails = new Map<string, Promise<void>>();

  constructor(private readonly log: StoreLogger) {}

  push(lessonId: string, task: () => Promise<void>, describe: string): void {
    const previous = this.tails.get(lessonId) ?? Promise.resolve();
    const next = previous.then(task).then(
      () => undefined,
      (error: unknown) => {
        // Warn, never rethrow: a lesson that cannot be written is still a lesson being taught.
        this.log.warn({ err: error, lessonId }, `lesson store could not ${describe}`);
      },
    );
    this.tails.set(lessonId, next);
    void next.then(() => {
      if (this.tails.get(lessonId) === next) this.tails.delete(lessonId);
    });
  }

  /** Waits for what is queued, then for anything queued while it was waiting. */
  async drain(): Promise<void> {
    while (this.tails.size > 0) {
      await Promise.all([...this.tails.values()]);
    }
  }
}

/** Write to `.tmp`, then rename: a reader never sees a half-written file. */
async function writeAtomic(path: string, body: string): Promise<void> {
  const temporary = `${path}.tmp`;
  await writeFile(temporary, body, "utf8");
  await rename(temporary, path);
}

export function createFileLessonStore(root: string, log: StoreLogger): LessonPersistence {
  const queue = new WriteQueue(log);
  const dirOf = (lessonId: string) => join(root, lessonId);

  return {
    load: (now) => loadLessons(root, now, log),

    write(lessonId, lesson) {
      const { items, ...rest } = lesson;
      const record: StoredRecord = { ...rest, itemIds: items.map((item) => item.visualId) };
      const body = JSON.stringify(record);
      queue.push(
        lessonId,
        async () => {
          await mkdir(dirOf(lessonId), { recursive: true });
          await writeAtomic(join(dirOf(lessonId), RECORD_FILE), body);
        },
        "write the lesson",
      );
    },

    writeItem(lessonId, item: BoardItem) {
      const body = JSON.stringify(item);
      queue.push(
        lessonId,
        async () => {
          await mkdir(dirOf(lessonId), { recursive: true });
          await writeAtomic(join(dirOf(lessonId), `${item.visualId}.json`), body);
        },
        "write a picture",
      );
    },

    removeItem(lessonId, visualId) {
      queue.push(
        lessonId,
        () => unlink(join(dirOf(lessonId), `${visualId}.json`)).catch(() => undefined),
        "remove a picture",
      );
    },

    remove(lessonId) {
      // Through the same queue as the writes, which is what makes it win against them.
      queue.push(
        lessonId,
        () => rm(dirOf(lessonId), { recursive: true, force: true }),
        "remove the lesson",
      );
    },

    drain: () => queue.drain(),
  };
}
