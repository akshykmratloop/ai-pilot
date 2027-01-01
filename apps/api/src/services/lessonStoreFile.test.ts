import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
 * Writing the lesson store to disk (task 1.12, commit 2). Loading it back is `lessonStoreLoad`.
 *
 * **Every test writes under `os.tmpdir()` and nowhere else.** The store holds the student's own
 * topic text, so a suite that wrote inside the repository would be one `git add -A` away from
 * committing a child's words to a public repo. `afterEach` removes the directory it made.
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

/** A store over `dir`, as `main.ts` builds one when `LESSON_STORE_PATH` is set. */
function onDisk(maxLessons = 500, now: () => number = Date.now): LessonStore {
  return new LessonStore(
    60_000,
    maxLessons,
    now,
    captured.log,
    createFileLessonStore(dir, captured.log),
  );
}

/** Flushes everything written so far, then opens a brand-new store over the same directory. */
async function restart(store: LessonStore): Promise<LessonStore> {
  await store.drain();
  return onDisk();
}

describe("a lesson written to disk", () => {
  it("comes back after a restart, with its pictures", async () => {
    const store = onDisk();
    store.open(ID(1), "primary", "hi", "doodle");
    store.saveItem(ID(1), item());
    store.save(plan(ID(1)), "primary", "hi", "doodle");

    const lesson = (await restart(store)).get(ID(1));
    expect(lesson.plan.title).toBe("How plants make food");
    expect(lesson.lang).toBe("hi");
    expect(lesson.style).toBe("doodle");
    expect(lesson.items).toHaveLength(1);
  });

  /** The board HTML is what a round trip most easily mangles, so it is compared in full. */
  it("brings its pictures back byte for byte", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    const drawn = item({ body: { format: "html", kind: "canvas", html: "<canvas/>\n<b>२५°</b>" } });
    store.saveItem(ID(1), drawn);

    expect((await restart(store)).get(ID(1)).items[0]).toEqual(drawn);
  });

  it("brings its question history back", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.recordExchange(ID(1), {
      question: "Why green?",
      answer: "Chlorophyll.",
      caption: "Chlorophyll is green",
      visualBrief: null,
    });

    expect((await restart(store)).get(ID(1)).history[0]?.caption).toBe("Chlorophyll is green");
  });

  /**
   * Per-item files have no order of their own, and the store's "the array is the order" rule rests
   * on having one: without `itemIds` a restart returns the pictures in filesystem order, and both
   * the eviction order and "the stored answer picture" become arbitrary.
   */
  it("keeps the order the pictures were drawn in", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    for (const n of [3, 1, 2]) {
      store.saveItem(ID(1), item({ visualId: VISUAL(n), origin: "talk", stepIndex: 1 }));
    }

    const reloaded = await restart(store);
    expect(reloaded.get(ID(1)).items.map((held) => held.visualId)).toEqual([
      VISUAL(3),
      VISUAL(1),
      VISUAL(2),
    ]);
  });

  it("leaves no temporary file behind", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item());
    await store.drain();

    expect(readdirSync(join(dir, ID(1))).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });
});

describe("what is deliberately not written", () => {
  /** There is nothing to resume until a plan exists, so a planless record stays in memory. */
  it("writes no record for a lesson whose plan never arrived", async () => {
    const store = onDisk();
    store.open(ID(1), "primary", "en", "auto");
    store.saveItem(ID(1), item());
    await store.drain();

    expect(existsSync(join(dir, ID(1), RECORD_FILE))).toBe(false);
    expect((await restart(store)).size).toBe(0);
  });

  it("creates no directory at all when no path is configured", async () => {
    const store = new LessonStore(60_000, 500, Date.now, captured.log);
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item());
    await store.drain();

    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("removing a lesson", () => {
  it("takes its directory with it when it expires", async () => {
    let now = 0;
    const store = onDisk(500, () => now);
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item());
    await store.drain();
    now = 60_001;
    store.sweep();
    await store.drain();

    expect(existsSync(join(dir, ID(1)))).toBe(false);
  });

  it("takes its directory with it when the store is full", async () => {
    const store = onDisk(1);
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.save(plan(ID(2)), "primary", "en", "auto");
    await store.drain();

    expect(existsSync(join(dir, ID(1)))).toBe(false);
    expect(existsSync(join(dir, ID(2)))).toBe(true);
  });

  /**
   * The remove goes through the SAME per-id queue as the writes. Outside it, a remove can overtake
   * writes that are already in flight and the deleted directory comes straight back.
   */
  it("wins against writes that were already in flight", async () => {
    let now = 0;
    const store = onDisk(500, () => now);
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item());
    store.saveItem(ID(1), item({ visualId: VISUAL(2), origin: "talk", stepIndex: 1 }));
    now = 60_001;
    store.sweep();
    await store.drain();

    expect(existsSync(join(dir, ID(1)))).toBe(false);
  });

  it("deletes the file of a picture a language switch dropped", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item({ visualId: VISUAL(1), stepIndex: 0 }));
    store.saveItem(ID(1), item({ visualId: VISUAL(2), stepIndex: 1 }));
    store.replacePlan(ID(1), plan(ID(1)), "hi", 1);
    await store.drain();

    expect(existsSync(join(dir, ID(1), `${VISUAL(1)}.json`))).toBe(true);
    expect(existsSync(join(dir, ID(1), `${VISUAL(2)}.json`))).toBe(false);
  });
});

describe("draining", () => {
  it("flushes a write that was enqueued while the drain was already running", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    const draining = store.drain();
    store.saveItem(ID(1), item({ visualId: VISUAL(5) }));
    await draining;

    expect(existsSync(join(dir, ID(1), `${VISUAL(5)}.json`))).toBe(true);
  });

  it("is a no-op with no path configured, so a shutdown never waits on nothing", async () => {
    const store = new LessonStore(60_000, 500, Date.now, captured.log);
    await expect(store.drain()).resolves.toBeUndefined();
  });

  /**
   * The measurement the plan asked for as confirmation rather than as a gate: one picture is one
   * `JSON.stringify` of at most 120 KB plus a threadpool write, which is why the store's own API
   * can stay synchronous inside a live SSE generator without costing B2 anything.
   */
  it("keeps a realistic lesson's writes off the caller's thread", async () => {
    const store = onDisk();
    store.save(plan(ID(1)), "primary", "en", "auto");
    const big = `<svg>${"x".repeat(100_000)}</svg>`;
    const started = performance.now();
    for (let n = 1; n <= 8; n += 1) {
      store.saveItem(
        ID(1),
        item({
          visualId: VISUAL(n),
          stepIndex: n - 1,
          body: { format: "html", kind: "svg", html: big },
        }),
      );
    }
    const enqueued = performance.now() - started;
    await store.drain();

    expect(enqueued).toBeLessThan(50);
    expect(readdirSync(join(dir, ID(1))).length).toBe(9);
  });
});

describe("a lesson that cannot be written", () => {
  /**
   * OneDrive and antivirus locks can make `rename` fail with EPERM, and this machine's repo sits
   * inside a synced folder — which is why the README recommends a path outside one. A failed write
   * must never take the class down with it: the student is in the middle of it.
   */
  it("warns and carries on rather than failing the lesson", async () => {
    const blocked = join(dir, "blocked");
    writeFileSync(blocked, "a file where the directory should be", "utf8");
    const store = new LessonStore(
      60_000,
      500,
      Date.now,
      captured.log,
      createFileLessonStore(join(blocked, "lessons"), captured.log),
    );

    store.save(plan(ID(1)), "primary", "en", "auto");
    store.saveItem(ID(1), item());
    await expect(store.drain()).resolves.toBeUndefined();
    // The class is untouched in memory; only the copy on disk is missing.
    expect(store.get(ID(1)).items).toHaveLength(1);
    expect(captured.warnings.length).toBeGreaterThan(0);
  });
});
