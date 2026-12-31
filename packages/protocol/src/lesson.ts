import { z } from "zod";
import { boundedText } from "./sanitize";

export const LEVELS = ["early", "primary", "middle", "senior"] as const;
export const LevelSchema = z.enum(LEVELS);
export type Level = z.infer<typeof LevelSchema>;

export const VISUAL_KINDS = ["svg", "canvas", "three"] as const;
export const VisualKindSchema = z.enum(VISUAL_KINDS);
export type VisualKind = z.infer<typeof VisualKindSchema>;

export const CreateLessonRequestSchema = z.object({
  topic: boundedText(2, 200),
  level: LevelSchema.default("primary"),
});
export type CreateLessonRequest = z.infer<typeof CreateLessonRequestSchema>;

export const AskQuestionRequestSchema = z.object({
  question: boundedText(2, 1000),
  currentStepIndex: z.number().int().min(0).max(20),
  deeper: z.boolean().default(false),
});
export type AskQuestionRequest = z.infer<typeof AskQuestionRequestSchema>;

export const RepairVisualRequestSchema = z.object({
  errorMessage: boundedText(1, 500),
});
export type RepairVisualRequest = z.infer<typeof RepairVisualRequestSchema>;

export const LessonStepSchema = z.object({
  index: z.number().int().min(0).max(20),
  title: boundedText(1, 80),
  narration: boundedText(1, 1200),
  caption: boundedText(1, 200),
  visualBrief: boundedText(1, 800),
  visualKind: VisualKindSchema,
});
export type LessonStep = z.infer<typeof LessonStepSchema>;

export const LessonPlanSchema = z.object({
  lessonId: z.string().uuid(),
  topic: boundedText(2, 200),
  title: boundedText(1, 120),
  summary: boundedText(1, 400),
  steps: z.array(LessonStepSchema).min(2).max(8),
});
export type LessonPlan = z.infer<typeof LessonPlanSchema>;

/** What the planner model returns; the server adds `lessonId` and `topic`. */
export const PlannerOutputSchema = LessonPlanSchema.omit({ lessonId: true, topic: true });
export type PlannerOutput = z.infer<typeof PlannerOutputSchema>;

export const MAX_VISUAL_HTML_CHARS = 120_000;

/** `stepIndex` carried by the visual that illustrates a student-question answer (plans have ≤ 8 steps). */
export const ANSWER_VISUAL_INDEX = 20;

export const StepVisualSchema = z.object({
  stepIndex: z.number().int().min(0).max(20),
  kind: VisualKindSchema,
  html: z.string().min(1).max(MAX_VISUAL_HTML_CHARS),
});
export type StepVisual = z.infer<typeof StepVisualSchema>;
