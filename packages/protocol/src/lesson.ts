import { z } from "zod";
import { LangCodeSchema } from "./language";
import { boundedText } from "./sanitize";

export const LEVELS = ["early", "primary", "middle", "senior"] as const;
export const LevelSchema = z.enum(LEVELS);
export type Level = z.infer<typeof LevelSchema>;

export const VISUAL_KINDS = ["svg", "canvas", "three"] as const;
export const VisualKindSchema = z.enum(VISUAL_KINDS);
export type VisualKind = z.infer<typeof VisualKindSchema>;

/**
 * The largest `stepIndex` anything may carry, and so the ceiling on every step-scoped bound.
 *
 * Deliberately a separate constant from `ANSWER_VISUAL_INDEX` below, even though both are 20
 * today. `ANSWER_VISUAL_INDEX` is a *sentinel* — one reserved slot meaning "an answer's picture"
 * — and task 1.9 retires it. This ceiling is not a sentinel and must outlive that deletion:
 * `apps/web/src/lib/perf/marks.ts` derives its upper bound from the sentinel today, so retiring
 * the sentinel without this would silently drop the bound with it.
 *
 * Declared here, above its first use, rather than beside `ANSWER_VISUAL_INDEX`: the schemas
 * below are built at module load, so a constant declared after them is in the temporal dead
 * zone and throws rather than reading 20.
 */
export const MAX_STEP_INDEX = 20;

export const CreateLessonRequestSchema = z.object({
  topic: boundedText(2, 200),
  level: LevelSchema.default("primary"),
  /**
   * `.default()` is safe here where it would not be on `LessonPlanSchema` below: callers type
   * themselves from `z.input` (`apps/web/src/lib/classroom/types.ts`), which keeps the field
   * optional for them, and every consumer of the OUTPUT type receives a parsed request that
   * always carries it.
   */
  lang: LangCodeSchema.default("en"),
});
export type CreateLessonRequest = z.infer<typeof CreateLessonRequestSchema>;

export const AskQuestionRequestSchema = z.object({
  question: boundedText(2, 1000),
  currentStepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
  deeper: z.boolean().default(false),
});
export type AskQuestionRequest = z.infer<typeof AskQuestionRequestSchema>;

/**
 * Teach the rest of this class in another language, from a given step onward.
 *
 * `lang` carries NO default, unlike `CreateLessonRequest.lang`. Creating a lesson without
 * saying the language means "the usual one"; switching language without saying which one is a
 * malformed request, and defaulting it would silently switch a Hindi class to English.
 *
 * `fromStepIndex` is the step the student is ON. Everything before it has already been taught
 * and is left exactly as it was heard — re-planning history would rewrite a lesson the student
 * has already sat through.
 */
export const ChangeLanguageRequestSchema = z.object({
  lang: LangCodeSchema,
  fromStepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
});
export type ChangeLanguageRequest = z.infer<typeof ChangeLanguageRequestSchema>;

export const RepairVisualRequestSchema = z.object({
  errorMessage: boundedText(1, 500),
  /** Which picture to redraw. The server reuses it, so a repair IS the same picture. */
  visualId: z.uuid(),
  /**
   * Narrower than `VisualOriginSchema` on purpose: only `plan` and `talk` have a producer
   * today. Accepting `sketch` or `drill` here would let a request the server cannot serve fall
   * through to `plan.steps[stepIndex]` and be echoed back as if it had been honoured. Each
   * origin widens this enum when its producer ships.
   */
  origin: z.enum(["plan", "talk"]),
});
export type RepairVisualRequest = z.infer<typeof RepairVisualRequestSchema>;

export const LessonStepSchema = z.object({
  index: z.number().int().min(0).max(MAX_STEP_INDEX),
  title: boundedText(1, 80),
  narration: boundedText(1, 1200),
  caption: boundedText(1, 200),
  visualBrief: boundedText(1, 800),
  visualKind: VisualKindSchema,
});
export type LessonStep = z.infer<typeof LessonStepSchema>;

export const LessonPlanSchema = z.object({
  lessonId: z.uuid(),
  topic: boundedText(2, 200),
  title: boundedText(1, 120),
  summary: boundedText(1, 400),
  steps: z.array(LessonStepSchema).min(2).max(8),
  /**
   * The first step index this plan re-planned in a new language; absent on a first plan.
   *
   * It is what lets the client tell the two halves of a switched lesson apart: steps below it
   * were taught in the previous language and keep their chip, steps from it up are the new
   * language. Without it a replacement plan is indistinguishable from a fresh one, and the
   * client would relabel the steps the student already heard.
   *
   * `.optional()` rather than `.default()` for the same reason as `reduced` below.
   */
  replacedFrom: z.number().int().min(0).max(MAX_STEP_INDEX).optional(),
  /**
   * A shorter class, built from the opening beat because the planner could not be reached.
   * The lesson still finishes; it is smaller, and the student is not told a lie about why.
   *
   * `.optional()` rather than `.default(false)` deliberately: a default makes the field
   * REQUIRED on the inferred output type, and thirteen files build a plan-shaped literal.
   * Read it as `=== true`.
   */
  reduced: z.boolean().optional(),
  /**
   * The language the lesson is taught in. Read it as `?? "en"`.
   *
   * `.optional()` for exactly the reason stated above `reduced`: a `.default()` would make this
   * REQUIRED on the inferred output type and break every plan-shaped literal in the tree.
   */
  lang: LangCodeSchema.optional(),
});
export type LessonPlan = z.infer<typeof LessonPlanSchema>;

/**
 * What the planner model returns; the server adds `lessonId` and `topic`.
 *
 * `lang` is omitted too: the server already knows the language — it put it in the prompt — so
 * leaving it in would ask the model to echo a value we would then have to validate against the
 * request anyway.
 */
export const PlannerOutputSchema = LessonPlanSchema.omit({
  lessonId: true,
  topic: true,
  lang: true,
  // Server-owned: the model is not told which steps it is replacing, only what to write.
  replacedFrom: true,
});
export type PlannerOutput = z.infer<typeof PlannerOutputSchema>;

/**
 * The streaming planner's first line: what a plan carries that is not a step.
 *
 * A plan streamed as one step per line has nowhere else to put its title and summary, and
 * both are required by `LessonPlanSchema`. Keeping them in a header line means a lesson is
 * still assemblable from a stream that stopped early — the header arrives first, so even a
 * two-line plan has a real title rather than a fabricated one.
 */
export const PlanHeaderSchema = LessonPlanSchema.pick({ title: true, summary: true });
export type PlanHeader = z.infer<typeof PlanHeaderSchema>;

export const MAX_VISUAL_HTML_CHARS = 120_000;

/** `stepIndex` carried by the visual that illustrates a student-question answer (plans have ≤ 8 steps). */
export const ANSWER_VISUAL_INDEX = 20;

export const StepVisualSchema = z.object({
  stepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
  kind: VisualKindSchema,
  html: z.string().min(1).max(MAX_VISUAL_HTML_CHARS),
});
export type StepVisual = z.infer<typeof StepVisualSchema>;
