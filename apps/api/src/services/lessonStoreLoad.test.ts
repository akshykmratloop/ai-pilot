import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LESSON_ID as ID,
  VISUAL_ID as VISUAL,
  boardItem as item,
  captureWarnings,
  lessonPlan as plan,
} from "../test/lessonDisk";
import { RECORD_FILE, createFileLessonStore } from "./lessonStoreFile";
import { LessonStore } from "./lessonStore";

/**
 * Reading the lesson store back at boot (task 1.12, commit 2).
 *
 * Everything on disk is untrusted input: bytes from an older schema, a half-written shutdown, or a
 * directory the operator also keeps other things in. **A resume is a convenience; a crash loop at
 * boot over one bad file is not acceptable**, so every case here asserts that the bad record is
 * dropped loudly and the rest of the directory still loads.
 *
 * Writes under `os.tmpdir()` only — the store holds the student's own topic text, and this
 * repository is public.
 */

let dir = "";
let captured = captureWarnings();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aria-lessons-"));
  captured = captureWarnings();
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function onDisk(now: () => number = Date.now): LessonStore {
  return new LessonStore(60_000, 500, now, captured.log, createFileLessonStore(dir, captured.log));
}

/** One good lesson with one picture, already flushed. */
async function seeded(): Promise<void> {
  const store = onDisk();
  store.save(plan(ID(1)), "primary", "en", "auto");
  store.saveItem(ID(1), item());
  await store.drain();
}

describe("a record that cannot be used", () => {
  it("is dropped when it is not JSON, and the rest still loads", async () => {
    await seeded();
    await mkdir(join(dir, ID(2)), { recursive: true });
    await writeFile(join(dir, ID(2), RECORD_FILE), "{ not json", "utf8");

    const reloaded = onDisk();
    expect(reloaded.size).toBe(1);
    expect(existsSync(join(dir, ID(2)))).toBe(false);
    expect(captured.warnings.some((line) => line.context.lessonId === ID(2))).toBe(true);
  });

  it("is dropped when the schema refuses it", async () => {
    await seeded();
    await mkdir(join(dir, ID(2)), { recursive: true });
    await writeFile(join(dir, ID(2), RECORD_FILE), JSON.stringify({ level: "primary" }), "utf8");

    expect(onDisk().size).toBe(1);
    expect(existsSync(join(dir, ID(2)))).toBe(false);
  });

  it("is dropped when it has already expired, by the store's own clock", async () => {
    // Written at t=0, so it expires at the store's 60 s TTL...
    const store = new LessonStore(
      60_000,
      500,
      () => 0,
      captured.log,
      createFileLessonStore(dir, captured.log),
    );
    store.save(plan(ID(1)), "primary", "en", "auto");
    await store.drain();

    // ...and this one boots a millisecond after that, judging the file by the same clock.
    expect(onDisk(() => 60_001).size).toBe(0);
    expect(existsSync(join(dir, ID(1)))).toBe(false);
  });

  /**
   * The directory name is how the record is addressed, so one that disagrees with it is a 404
   * waiting to happen: the id in the URL would never find the plan inside.
   */
  it("is dropped when its plan names a different lesson", async () => {
    await seeded();
    const path = join(dir, ID(1), RECORD_FILE);
    const record: unknown = JSON.parse(readFileSync(path, "utf8"));
    writeFileSync(path, JSON.stringify({ ...(record as object), plan: plan(ID(9)) }), "utf8");

    expect(onDisk().size).toBe(0);
  });
});

describe("a picture that cannot be used", () => {
  it("is dropped when the file name disagrees with the id inside it", async () => {
    await seeded();
    writeFileSync(
      join(dir, ID(1), `${VISUAL(1)}.json`),
      JSON.stringify(item({ visualId: VISUAL(7) })),
      "utf8",
    );

    // The class still resumes; it is one picture short, and says so in the log.
    const reloaded = onDisk();
    expect(reloaded.get(ID(1)).items).toHaveLength(0);
    expect(captured.warnings.some((line) => line.context.visualId === VISUAL(1))).toBe(true);
  });

  it("is dropped when the schema refuses it", async () => {
    await seeded();
    writeFileSync(join(dir, ID(1), `${VISUAL(1)}.json`), JSON.stringify({ visualId: 1 }), "utf8");

    expect(onDisk().get(ID(1)).items).toHaveLength(0);
  });

  it("is deleted when the record does not list it", async () => {
    await seeded();
    const stray = join(dir, ID(1), `${VISUAL(8)}.json`);
    writeFileSync(stray, JSON.stringify(item({ visualId: VISUAL(8) })), "utf8");

    const reloaded = onDisk();
    expect(reloaded.get(ID(1)).items.map((held) => held.visualId)).toEqual([VISUAL(1)]);
    expect(existsSync(stray)).toBe(false);
  });
});

describe("what is not ours", () => {
  /**
   * Left alone, not deleted. The directory is the operator's choice and may hold things we never
   * wrote; removing a path we did not create is a worse outcome than ignoring it, which is why
   * this differs from the UUID-named directories above.
   */
  it("is ignored rather than removed, and said so in the log", async () => {
    await seeded();
    const foreign = join(dir, "notes.txt");
    writeFileSync(foreign, "the operator's own file", "utf8");

    expect(onDisk().size).toBe(1);
    expect(existsSync(foreign)).toBe(true);
    expect(captured.warnings.some((line) => line.context.entry === "notes.txt")).toBe(true);
  });

  it("starts empty when the directory does not exist yet", () => {
    const fresh = new LessonStore(
      60_000,
      500,
      Date.now,
      captured.log,
      createFileLessonStore(join(dir, "not-created-yet"), captured.log),
    );
    expect(fresh.size).toBe(0);
  });
});
