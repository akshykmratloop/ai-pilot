import type { LangCode, Level, LessonPlan, StyleChoice } from "@aipilot/protocol";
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
  /**
   * The lesson-level style CHOICE, which may be "auto".
   *
   * Stored because it outlives the create call. Without it an explicit choice is lost the
   * moment the plan is saved, and every later picture — an answer visual, a talk repair, a
   * re-plan after a language switch — would quietly fall back to the default while the student
   * believed they had chosen something. What each picture was actually DRAWN in lives on the
   * board item, not here.
   */
  style: StyleChoice;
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

  save(plan: LessonPlan, level: Level, lang: LangCode, style: StyleChoice): void {
    this.sweep();
    if (this.lessons.size >= this.maxLessons) {
      const oldest = this.lessons.keys().next().value;
      if (oldest !== undefined) this.lessons.delete(oldest);
    }
    this.lessons.set(plan.lessonId, {
      plan,
      level,
      lang,
      style,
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

  /**
   * A new plan for a lesson already under way, as the mid-class language switch produces.
   *
   * Deliberately not `save`: that one resets `history`, which would throw away everything the
   * student has asked so far because they changed language. The exchanges stay — they are in
   * the previous language, and `tutorPrompt` fences them as data, so the worst case is context
   * the model has to read across a language boundary rather than a conversation that vanished.
   */
  replacePlan(lessonId: string, plan: LessonPlan, lang: LangCode): void {
    const lesson = this.get(lessonId);
    lesson.plan = plan;
    lesson.lang = lang;
    lesson.expiresAt = this.now() + this.ttlMs;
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
