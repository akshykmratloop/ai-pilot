import { VisualKindSchema, boundedText } from "@aipilot/protocol";
import { z } from "zod";

export const ModerationVerdictSchema = z.object({
  allowed: z.boolean(),
  reason: boundedText(1, 200),
});
export type ModerationVerdict = z.infer<typeof ModerationVerdictSchema>;

export const TutorAnswerSchema = z.object({
  narration: boundedText(1, 1500),
  caption: boundedText(1, 200),
  newVisual: z.object({ brief: boundedText(1, 800), kind: VisualKindSchema }).nullable(),
});
export type TutorAnswer = z.infer<typeof TutorAnswerSchema>;
