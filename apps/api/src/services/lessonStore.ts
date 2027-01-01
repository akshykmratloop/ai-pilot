import {
  MAX_STORED_ITEMS,
  type BoardItem,
  type ExchangeTurn,
  type LangCode,
  type Level,
  type LessonPlan,
  type StoredLesson,
  type StyleChoice,
} from "@aipilot/protocol";

export class LessonNotFoundError extends Error {
  constructor() {
    super("Lesson not found or expired");
    this.name = "LessonNotFoundError";
  }
}

/**
 * What the store logs through.
 *
 * Narrower than the services' `Logger` on purpose: the store has exactly one thing to say, and a
 * store that could log anything would invite the rest of the product's logging to move in here.
 */
export interface StoreLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

/**
 * A picture arrived for a lesson the store has never heard of.
 *
 * It is a warning rather than a silent return because a silent return is how the first version of
 * task 1.12 would have dropped step 0's picture in production without anyone finding out — see
 * `lessonStore.items.test.ts`.
 */
export const ITEM_ORPHANED_MESSAGE = "board item has no lesson to belong to";

/**
 * Somewhere a lesson outlives the process (task 1.12, commit 2).
 *
 * Every write ENQUEUES and returns, so the store's own API stays synchronous and no caller — none
 * of which can wait — changes shape. `drain()` is the answer to "fire and forget loses the last
 * write on exit": the shutdown handler awaits it after `app.close()`.
 *
 * One picture per call rather than the whole record, because a record with twelve pictures is
 * ~1.4 MB and rewriting all of it for each new one is work a live class pays for.
 */
export interface LessonPersistence {
  /**
   * Read once, at construction, newest last so the LRU evicts the oldest first.
   *
   * `now` is the STORE's clock, not the filesystem's: a store built with a fake clock must judge
   * what it loads by the same clock it judges everything else by, or an expiry check on disk and
   * an expiry check in memory disagree.
   */
  load(now: number): Array<[string, StoredLesson]>;
  /** The record without its pictures, plus the ordered ids that name them. */
  write(lessonId: string, lesson: StoredLesson): void;
  writeItem(lessonId: string, item: BoardItem): void;
  /** One picture's file, after an eviction or a language switch dropped it from the record. */
  removeItem(lessonId: string, visualId: string): void;
  remove(lessonId: string): void;
  drain(): Promise<void>;
}

/**
 * What the store uses when `LESSON_STORE_PATH` is unset: nothing is written, no directory is
 * created, and `drain()` is a resolved promise — so the feature has a real kill switch rather
 * than a configured path that happens to be empty.
 */
export const NO_PERSISTENCE: LessonPersistence = {
  load: () => [],
  write: () => undefined,
  writeItem: () => undefined,
  removeItem: () => undefined,
  remove: () => undefined,
  drain: () => Promise.resolve(),
};

/**
 * The record as the store holds it: a complete lesson, or one whose plan has not arrived yet.
 *
 * It exists because step 0's picture is drawn by the opener and reaches the store two to six
 * seconds BEFORE the planner closes and `save()` runs. Without somewhere to put it, the first
 * picture a student ever sees would be the one picture a resumed class could not show.
 *
 * `get()` still throws for a planless record, so no consumer ever sees the null: `questionService`,
 * `redraw` and `replanFrom` all destructure the record and use `plan.*`, and a nullable `plan` on
 * the public type would break every one of them to describe a state none of them can reach.
 */
type OpenLesson = Omit<StoredLesson, "plan"> & { plan: LessonPlan | null };

/** Narrows an open record to a complete one, so `get()` drops the null without a cast. */
function hasPlan(lesson: OpenLesson): lesson is OpenLesson & StoredLesson {
  return lesson.plan !== null;
}

/**
 * Where a picture lands when its `visualId` is new: the slot of the one it replaces, or nowhere.
 *
 * A restyle mints a fresh id but redraws the same step, so it must replace rather than accumulate.
 * An answer's picture appends, because a class may ask many questions and each answer keeps its own.
 */
function slotFor(held: readonly BoardItem[], item: BoardItem): number {
  if (item.origin === "talk") return -1;
  return held.findIndex(
    (candidate) => candidate.origin === item.origin && candidate.stepIndex === item.stepIndex,
  );
}

/**
 * Makes room at the cap by dropping the OLDEST ANSWER picture — never the incoming one.
 *
 * Dropping the arrival would be the one outcome this task must not produce: a repair and a restyle
 * both resolve the client's `visualId` against this record, so a full lesson would make the picture
 * the student is looking at un-repairable and un-restylable. Answer pictures are the safe victim
 * because the client only ever holds the latest one. If only plan items remain the oldest of those
 * goes, which cannot happen below nine steps.
 */
function evictOne(held: BoardItem[]): BoardItem[] {
  const oldestTalk = held.findIndex((candidate) => candidate.origin === "talk");
  return held.splice(oldestTalk >= 0 ? oldestTalk : 0, 1);
}

const MAX_HISTORY = 4;

/** In-memory MVP store; swapped for a database-backed one when persistence lands. */
export class LessonStore {
  private readonly lessons = new Map<string, OpenLesson>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxLessons = 500,
    private readonly now: () => number = Date.now,
    /**
     * Silent by default, and passed for real at `main.ts`.
     *
     * The default exists because most of this suite constructs a store for one assertion and has
     * no logger to give it; the one production construction site has one in scope already.
     */
    private readonly log: StoreLogger = { warn: () => undefined },
    /** Unset means in-memory only, which is the shipped default; see `NO_PERSISTENCE`. */
    private readonly disk: LessonPersistence = NO_PERSISTENCE,
  ) {
    for (const [lessonId, lesson] of disk.load(now())) this.lessons.set(lessonId, lesson);
  }

  /** Waits for every queued write, so a shutdown does not lose the last picture. */
  drain(): Promise<void> {
    return this.disk.drain();
  }

  /**
   * Opens the record at `plan_started`, before the plan exists.
   *
   * This is now the insertion point, so it carries the sweep and the LRU eviction that `save()`
   * used to do.
   */
  open(lessonId: string, level: Level, lang: LangCode, style: StyleChoice): void {
    this.insert(lessonId, { plan: null, level, lang, style, history: [], items: [] });
  }

  /**
   * Fills the open record with the finished plan — it does not replace it.
   *
   * Replacing is what the previous version did, and doing the same now would reset `items` to
   * empty and lose step 0's picture at the last moment. It still upserts when no record is open,
   * because `buildReducedPlan` and most of the store's own tests call `save()` on its own.
   */
  save(plan: LessonPlan, level: Level, lang: LangCode, style: StyleChoice): void {
    const open = this.find(plan.lessonId);
    if (!open) {
      this.insert(plan.lessonId, { plan, level, lang, style, history: [], items: [] });
      return;
    }
    open.plan = plan;
    open.level = level;
    open.lang = lang;
    open.style = style;
    open.expiresAt = this.now() + this.ttlMs;
    this.persist(plan.lessonId, open);
  }

  get(lessonId: string): StoredLesson {
    const lesson = this.find(lessonId);
    if (!lesson || !hasPlan(lesson)) throw new LessonNotFoundError();
    return lesson;
  }

  /**
   * A new plan for a lesson already under way, as the mid-class language switch produces.
   *
   * Deliberately not `save`: that one resets `history`, which would throw away everything the
   * student has asked so far because they changed language. The exchanges stay — they are in
   * the previous language, and `tutorPrompt` fences them as data, so the worst case is context
   * the model has to read across a language boundary rather than a conversation that vanished.
   *
   * **Every planned picture at or after `fromStepIndex` is dropped**, not merely those beyond the
   * new length. Those pictures illustrate words that are no longer being taught; this runs BEFORE
   * the replacement pictures stream, and a failure is not stored — so keeping them would leave an
   * English picture to replay as ready inside a class that is now in Hindi. The reducer already
   * resets those slots live (`reducer.plan.ts:52-55`); this is the store agreeing with it.
   */
  replacePlan(lessonId: string, plan: LessonPlan, lang: LangCode, fromStepIndex: number): void {
    const lesson = this.get(lessonId);
    lesson.plan = plan;
    lesson.lang = lang;
    const stale = lesson.items.filter(
      (item) => item.origin === "plan" && item.stepIndex >= fromStepIndex,
    );
    lesson.items = lesson.items.filter((item) => !stale.includes(item));
    lesson.expiresAt = this.now() + this.ttlMs;
    for (const item of stale) this.disk.removeItem(lessonId, item.visualId);
    this.persist(lessonId, lesson);
  }

  /**
   * Remembers one picture, so a reload can put it back and a repair can name it.
   *
   * Three rules, in this order: an item whose `visualId` is already held replaces it in place (a
   * repair reuses the id deliberately); otherwise a planned picture replaces the one in its slot
   * (a restyle); otherwise it appends. Rule one has to come first — without it a replayed
   * duplicate id lands on a ready slot, `readySlot` marks it `repaired`, and the resumed class has
   * spent its one automatic redraw before anything crashed.
   */
  saveItem(lessonId: string, item: BoardItem): void {
    const lesson = this.find(lessonId);
    if (!lesson) {
      this.log.warn({ lessonId, visualId: item.visualId }, ITEM_ORPHANED_MESSAGE);
      return;
    }
    const held = lesson.items;
    const reused = held.findIndex((candidate) => candidate.visualId === item.visualId);
    const slot = reused >= 0 ? reused : slotFor(held, item);
    if (slot >= 0) {
      const replaced = held[slot];
      held[slot] = item;
      if (replaced && replaced.visualId !== item.visualId) {
        this.disk.removeItem(lessonId, replaced.visualId);
      }
    } else {
      if (held.length >= MAX_STORED_ITEMS) {
        const [evicted] = evictOne(held);
        if (evicted) this.disk.removeItem(lessonId, evicted.visualId);
      }
      held.push(item);
    }
    /* The picture's own file is written even while the record is planless: step 0's picture
       arrives first, and `save()` then writes the record that names it. */
    this.disk.writeItem(lessonId, item);
    this.persist(lessonId, lesson);
  }

  /**
   * The picture the client just named, or nothing.
   *
   * Nothing rather than a throw, and nothing for an unknown lesson too: every caller is deciding
   * between a redraw and a 404, and both answers are the same 404.
   */
  findItem(lessonId: string, visualId: string): BoardItem | undefined {
    return this.find(lessonId)?.items.find((item) => item.visualId === visualId);
  }

  /**
   * Forgets a record that never got a plan.
   *
   * `open()` runs before the moderation verdict, so without this a blocked or aborted lesson would
   * hold the student's own topic text — and any picture already drawn for it — for the full TTL.
   * A lesson that did get a plan is left alone, which is what makes this safe to call in a
   * `finally`.
   */
  discard(lessonId: string): void {
    const lesson = this.lessons.get(lessonId);
    if (lesson?.plan === null) this.forget(lessonId);
  }

  recordExchange(lessonId: string, turn: ExchangeTurn): void {
    const lesson = this.get(lessonId);
    lesson.history = [...lesson.history, turn].slice(-MAX_HISTORY);
    lesson.expiresAt = this.now() + this.ttlMs;
    this.persist(lessonId, lesson);
  }

  sweep(): void {
    const now = this.now();
    for (const [id, lesson] of this.lessons) {
      if (lesson.expiresAt <= now) this.forget(id);
    }
  }

  get size(): number {
    return this.lessons.size;
  }

  /** The only read that sees a planless record; everything public goes through `get()`. */
  private find(lessonId: string): OpenLesson | undefined {
    const lesson = this.lessons.get(lessonId);
    if (!lesson) return undefined;
    if (lesson.expiresAt <= this.now()) {
      this.forget(lessonId);
      return undefined;
    }
    return lesson;
  }

  private insert(lessonId: string, record: Omit<OpenLesson, "expiresAt">): void {
    this.sweep();
    if (this.lessons.size >= this.maxLessons) {
      const oldest = this.lessons.keys().next().value;
      if (oldest !== undefined) this.forget(oldest);
    }
    const lesson = { ...record, expiresAt: this.now() + this.ttlMs };
    this.lessons.set(lessonId, lesson);
    this.persist(lessonId, lesson);
  }

  /** Gone from memory and from disk, in that order and through the one write queue. */
  private forget(lessonId: string): void {
    this.lessons.delete(lessonId);
    this.disk.remove(lessonId);
  }

  /**
   * Writes the record, but only once it has a plan.
   *
   * A planless record is never persisted: there is nothing to resume until a plan exists, and a
   * half-written class on disk would have to be described by a schema of its own.
   */
  private persist(lessonId: string, lesson: OpenLesson): void {
    if (hasPlan(lesson)) this.disk.write(lessonId, lesson);
  }
}
