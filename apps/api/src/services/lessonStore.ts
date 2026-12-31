import type { LangCode, Level, LessonPlan } from "@aipilot/protocol";
import type { ExchangeTurn } from "./teacher/prompts/tutor";

export class LessonNotFoundError extends Error {
  constructor() {
    super("Lesson not found or expired");
    this.name = "LessonNotFoundError";
  }
}

export interface StoredLesson {
  plan: LessonPlan;
  level: Level;
  /**
   * Stored beside the plan rather than read off it: `LessonPlan.lang` is optional (a
   * plan-shaped literal must stay buildable), while every consumer of a stored lesson needs a
   * definite answer. A question asked of a Hindi lesson has to be answered in Hindi, and
   * `questionService` and `repairService` both read this record to decide.
   */
  lang: LangCode;
  history: ExchangeTurn[];
  expiresAt: number;
}

const MAX_HISTORY = 4;

/** In-memory MVP store; swapped for a database-backed one when persistence lands. */
export class LessonStore {
  private readonly lessons = new Map<string, StoredLesson>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxLessons = 500,
    private readonly now: () => number = Date.now,
  ) {}

  save(plan: LessonPlan, level: Level, lang: LangCode): void {
    this.sweep();
    if (this.lessons.size >= this.maxLessons) {
      const oldest = this.lessons.keys().next().value;
      if (oldest !== undefined) this.lessons.delete(oldest);
    }
    this.lessons.set(plan.lessonId, {
      plan,
      level,
      lang,
      history: [],
      expiresAt: this.now() + this.ttlMs,
    });
  }

  get(lessonId: string): StoredLesson {
    const lesson = this.lessons.get(lessonId);
    if (!lesson || lesson.expiresAt <= this.now()) {
      this.lessons.delete(lessonId);
      throw new LessonNotFoundError();
    }
    return lesson;
  }

  recordExchange(lessonId: string, turn: ExchangeTurn): void {
    const lesson = this.get(lessonId);
    lesson.history = [...lesson.history, turn].slice(-MAX_HISTORY);
    lesson.expiresAt = this.now() + this.ttlMs;
  }

  sweep(): void {
    const now = this.now();
    for (const [id, lesson] of this.lessons) {
      if (lesson.expiresAt <= now) this.lessons.delete(id);
    }
  }

  get size(): number {
    return this.lessons.size;
  }
}
