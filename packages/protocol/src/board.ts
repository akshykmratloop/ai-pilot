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
 * A SceneScript document: ~150–350 tokens of line-oriented source that the board engine renders,
 * instead of 2.5–4.5k tokens of model-written HTML. Plan §3.1.
 */
export const MAX_SCENE_TEXT_CHARS = 6_000;

export const SceneSchema = z.object({
  format: z.literal("scene"),
  version: z.literal(1),
  preset: StyleIdSchema,
  lang: LangCodeSchema,
  /**
   * A plain bounded string, deliberately NOT `boundedText`.
   *
   * Two measured reasons, not a style preference. (1) `boundedText` carries a `.transform`, and its
   * INPUT-side JSON Schema therefore advertises the raw headroom cap — probed at `maxLength: 24000`
   * for a 6,000 bound — so a model reading the schema is told it may emit four times what the
   * schema will accept. That is the same defect class as the `io: "input"` P0 in
   * `providers/llm/anthropic/mapper.ts`. (2) `cleanText` is built for prose: it collapses runs of
   * horizontal space, which is harmless here only by luck, and its grapheme bounds would measure
   * label text a second time in a different place from `board-engine/text.ts`, which owns per-label
   * bounding. Scene text is a program consumed by the tolerant parser, which validates every token
   * itself; it is never rendered as prose.
   */
  text: z.string().min(1).max(MAX_SCENE_TEXT_CHARS),
  /** Reconciliation revision; a restyle or repair bumps it so a late frame cannot overwrite a new one. */
  rev: z.number().int().min(0),
});
export type Scene = z.infer<typeof SceneSchema>;

/**
 * One picture on the board, with a name of its own.
 *
 * `visualId` is minted at the generation site before the model is called, so a picture that
 * FAILS is still nameable and can be retried or reported against. A repair reuses the id — that
 * is what makes a redraw the same picture rather than a new one.
 *
 * `body` is a two-member discriminated union as of task 1.8a, which added `SceneSchema` beside
 * `HtmlVisualSchema` — the one-line change the one-member union was built to allow.
 */
export const BoardItemSchema = z
  .object({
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
    body: z.discriminatedUnion("format", [HtmlVisualSchema, SceneSchema]),
  })
  .superRefine((item, ctx) => {
    /**
     * A scene states its preset and language twice: once on the item, once in the body, because the
     * sandbox is handed a `Scene` and never a `BoardItem`. Duplication that is merely assumed to
     * agree eventually disagrees, and the failure is silent and user-visible: `board.ts` promises
     * `style` is "what the classroom's style control reads", so a body drawn in `doodle` under an
     * item labelled `flat_vector` makes the control display a style that is not on the board. Pinned
     * here rather than trusted. `board-engine/parser.ts` reports a disagreeing `S` header as a
     * repair, and the producer writes `style`/`preset` from the parser's effective preset.
     */
    if (item.body.format !== "scene") return;
    if (item.body.preset !== item.style) {
      ctx.addIssue({
        code: "custom",
        path: ["body", "preset"],
        message: `Scene preset "${item.body.preset}" must match the item style "${item.style}".`,
      });
    }
    if (item.body.lang !== item.lang) {
      ctx.addIssue({
        code: "custom",
        path: ["body", "lang"],
        message: `Scene language "${item.body.lang}" must match the item language "${item.lang}".`,
      });
    }
  });
export type BoardItem = z.infer<typeof BoardItemSchema>;

/**
 * A board item whose body is HTML, which is what the per-visual `srcdoc` iframe can draw.
 *
 * The two body formats go to two different renderers — HTML to a fresh frame per picture, a scene
 * to the persistent board — so every consumer of `body.html` has to say which it handles.
 */
export type HtmlBoardItem = BoardItem & { body: HtmlVisual };

/**
 * A guard rather than a cast, so adding the scene renderer is a compiler error at each site that
 * still assumes HTML, instead of a runtime `undefined` reaching `buildSandboxDocument`.
 */
export function isHtmlVisual(item: BoardItem): item is HtmlBoardItem {
  return item.body.format === "html";
}

/**
 * A board item whose body is SceneScript, which is what the persistent board frame draws.
 *
 * The other half of the pair above, added by task 1.8a slice 3 — the first code that draws a scene.
 * Until then only the HTML side had a name, which is why it is here and not beside `SceneSchema`:
 * the narrowing exists for consumers, and the scene path only just acquired one.
 */
export type SceneBoardItem = BoardItem & { body: Scene };

/** The scene twin of `isHtmlVisual`, so a stage routes on a guard rather than on a string. */
export function isSceneVisual(item: BoardItem): item is SceneBoardItem {
  return item.body.format === "scene";
}
