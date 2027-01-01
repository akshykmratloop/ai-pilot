import { readFileSync, readdirSync, rmSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { BoardItemSchema, type BoardItem, type StoredLesson } from "@aipilot/protocol";
import type { StoreLogger } from "./lessonStore";
import { RECORD_FILE, StoredRecordSchema } from "./lessonStoreRecord";

/**
 * Reading the lesson directory back at boot (task 1.12, commit 2).
 *
 * **Everything here is untrusted input.** A file on disk is not a value this process produced; it
 * is bytes, possibly from an older schema, a half-written shutdown, or a directory the operator
 * also keeps other things in. So each part is parsed by the schema that owns it — the record
 * header by `StoredRecordSchema`, each picture by `BoardItemSchema` — and anything that fails is
 * dropped rather than coerced.
 *
 * Each part exactly once, deliberately: re-parsing the assembled lesson through
 * `StoredLessonSchema` would validate the plan and up to 1.4 MB of board HTML a second time per
 * lesson, which at `MAX_LESSONS` is real work at boot for no extra guarantee.
 *
 * **A resume is a convenience; a crash loop at boot is not acceptable.** Nothing in this file
 * throws: a bad record costs that one class.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One item file, or nothing. The filename is how `findItem` will ask for it, so it must agree. */
function readItem(dir: string, visualId: string, log: StoreLogger): BoardItem | undefined {
  const path = join(dir, `${visualId}.json`);
  try {
    const parsed = BoardItemSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
    if (!parsed.success) {
      log.warn({ visualId }, "stored picture failed its schema; dropping it");
      return undefined;
    }
    if (parsed.data.visualId !== visualId) {
      // A file that lies about its own id is a 404 waiting to happen.
      log.warn({ visualId, found: parsed.data.visualId }, "stored picture has the wrong id");
      return undefined;
    }
    return parsed.data;
  } catch {
    log.warn({ visualId }, "stored picture could not be read; dropping it");
    return undefined;
  }
}

/** Deletes the `.json` files this lesson's record does not name. Never anything else. */
function pruneUnlisted(dir: string, keep: ReadonlySet<string>): void {
  for (const name of readdirSync(dir)) {
    if (name === RECORD_FILE || !name.endsWith(".json")) continue;
    if (keep.has(name.slice(0, -".json".length))) continue;
    try {
      unlinkSync(join(dir, name));
    } catch {
      /* Already gone, or locked by a sync client. Either way it is dropped from the record. */
    }
  }
}

function readLesson(
  root: string,
  lessonId: string,
  now: number,
  log: StoreLogger,
): StoredLesson | undefined {
  const dir = join(root, lessonId);
  const parsed = StoredRecordSchema.safeParse(
    JSON.parse(readFileSync(join(dir, RECORD_FILE), "utf8")),
  );
  if (!parsed.success) {
    log.warn({ lessonId }, "stored lesson failed its schema; dropping it");
    return undefined;
  }
  const { itemIds, ...record } = parsed.data;
  if (record.plan.lessonId !== lessonId) {
    log.warn({ lessonId, found: record.plan.lessonId }, "stored lesson names another lesson");
    return undefined;
  }
  if (record.expiresAt <= now) return undefined;
  pruneUnlisted(dir, new Set(itemIds));
  // Ordered by `itemIds`, because per-item files have no order of their own and both the
  // eviction order and "the stored talk item" depend on having one.
  const items = itemIds
    .map((visualId) => readItem(dir, visualId, log))
    .filter((item): item is BoardItem => item !== undefined);
  return { ...record, items };
}

/**
 * Every resumable lesson in `root`, oldest first so the store's LRU evicts the oldest first.
 *
 * A UUID-named directory is ours, so an unusable one is deleted. An entry that is NOT a lesson is
 * warned about and **left alone**: the directory is the operator's choice and may hold things we
 * never wrote, and removing a path we did not create is a worse outcome than ignoring it.
 */
export function loadLessons(
  root: string,
  now: number,
  log: StoreLogger,
): Array<[string, StoredLesson]> {
  let entries: string[];
  try {
    entries = readdirSync(root);
  } catch {
    return [];
  }
  const loaded: Array<[string, StoredLesson]> = [];
  for (const entry of entries) {
    if (!UUID.test(entry)) {
      log.warn({ entry }, "not a lesson directory; leaving it alone");
      continue;
    }
    let lesson: StoredLesson | undefined;
    try {
      lesson = readLesson(root, entry, now, log);
    } catch {
      log.warn({ lessonId: entry }, "stored lesson could not be read; dropping it");
    }
    if (lesson) loaded.push([entry, lesson]);
    else rmSync(join(root, entry), { recursive: true, force: true });
  }
  return loaded.sort(([, a], [, b]) => a.expiresAt - b.expiresAt);
}
