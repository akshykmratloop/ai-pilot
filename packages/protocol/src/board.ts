import { z } from "zod";
import { LangCodeSchema } from "./language";
import { MAX_STEP_INDEX, MAX_VISUAL_HTML_CHARS, VisualKindSchema } from "./lesson";
import { StyleIdSchema } from "./styles";

/**
 * Where a picture came from. This is what finally replaces addressing a picture by its step
 * index alone: an answer's picture is `talk`, not "the one at index 20".
 *
 * Only `plan` and `talk` have a producer today. The rest are named now because they are the
 * stored item's own history and task 1.12 persists it — a picture drawn from a sketch in Phase 3
 * must not need a schema migration to say so. Routes validate the narrower set they can serve
 * (see `RepairVisualRequestSchema`), so naming an origin here does not mean accepting it.
 */
export const VISUAL_ORIGINS = ["plan", "talk", "sketch", "upload", "drill", "restyle"] as const;
export const VisualOriginSchema = z.enum(VISUAL_ORIGINS);
export type VisualOrigin = z.infer<typeof VisualOriginSchema>;

/** A picture as a complete HTML document, rendered in a sandboxed iframe. */
export const HtmlVisualSchema = z.object({
  format: z.literal("html"),
  kind: VisualKindSchema,
  html: z.string().min(1).max(MAX_VISUAL_HTML_CHARS),
});
export type HtmlVisual = z.infer<typeof HtmlVisualSchema>;

/**
 * One picture on the board, with a name of its own.
 *
 * `visualId` is minted at the generation site before the model is called, so a picture that
 * FAILS is still nameable and can be retried or reported against. A repair reuses the id — that
 * is what makes a redraw the same picture rather than a new one.
 *
 * `body` is a one-member discriminated union on purpose. Task 1.8a adds `SceneSchema` beside
 * `HtmlVisualSchema`, and a union that already exists makes that a one-line change instead of a
 * breaking reshape of every consumer. Verified against zod 4.6.7: a single member parses, and
 * still rejects a wrong or missing discriminator (`board.test.ts` pins all three).
 */
export const BoardItemSchema = z.object({
  visualId: z.uuid(),
  stepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
  origin: VisualOriginSchema,
  /**
   * The language the picture was DRAWN in, which after a mid-class switch is not the language
   * the lesson is now in.
   *
   * Required, not optional: the sandbox document needs `<html lang>` and the Devanagari font
   * stack per frame, and a picture whose labels are Hindi inside a frame marked `en` gets the
   * wrong shaping — which is requirement C3. Steps taught before a switch keep their original
   * pictures, so per-item is the only place this answer can live; per-lesson would relabel them.
   */
  lang: LangCodeSchema,
  /**
   * The style the picture was actually DRAWN in — required, because a picture is drawn in
   * exactly one style and the board item is assembled in exactly one place.
   *
   * This, not the step, is what the classroom's style control reads. After a restyle the
   * step still carries the planner's original pick, so showing `step.style` would make the
   * control state a style that is not on screen.
   */
  style: StyleIdSchema,
  body: z.discriminatedUnion("format", [HtmlVisualSchema]),
});
export type BoardItem = z.infer<typeof BoardItemSchema>;
