import { z } from "zod";
import type { Localized } from "../language";

/** The owner's six groups plus the bonus group of combined techniques. */
export const STYLE_GROUPS = [
  "illustration",
  "animation",
  "diagram",
  "graphics_data",
  "interactive",
  "realistic",
  "bonus",
] as const;
export const StyleGroupSchema = z.enum(STYLE_GROUPS);
export type StyleGroup = (typeof STYLE_GROUPS)[number];

/** Which engine draws it. Named by capability, not by library, so a library can be swapped. */
export const RENDERERS = [
  "svg",
  "sketch",
  "iso",
  "parallax",
  "layout",
  "chart",
  "math",
  "three",
  "cinematic3d",
  "acts",
] as const;
export type Renderer = (typeof RENDERERS)[number];

/** The named arrangements a diagram style can ask for. `null` means the style free-places. */
export const LAYOUT_IDS = [
  "flow",
  "row",
  "col",
  "tree",
  "ring",
  "grid",
  "venn",
  "mind",
  "seq",
  "arch",
  "journey",
  "timeline",
  "panel",
  "act",
] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

/**
 * What the student can do with the picture. `stepper` means it advances in stages rather
 * than being dragged; `sim` means it has live parameters.
 */
export const INTERACTIONS = ["none", "2d", "3d", "sim", "stepper"] as const;
export type Interaction = (typeof INTERACTIONS)[number];

/** How "zoom in on that" is honoured: by the host frame, the viewBox, a camera, or an axis. */
export const ZOOM_KINDS = ["host", "viewbox", "camera", "axis"] as const;
export type ZoomKind = (typeof ZOOM_KINDS)[number];

/**
 * Whether a browser can really do this style (E5). `approximated` and `partial` MUST carry a
 * `note`, and the picker MUST show it: telling a child they are seeing AR when they are
 * seeing a 3D viewer is a small lie that costs trust.
 */
export const HONESTY = ["true", "partial", "approximated"] as const;
export type Honesty = (typeof HONESTY)[number];

/** Which path draws this style in Phase 1, before the scene engine is gated in. */
export const PHASE1_PATHS = ["scene", "html_three"] as const;
export type Phase1Path = (typeof PHASE1_PATHS)[number];

/**
 * The owner's 35 ids, in the owner's order (§4 of the approved plan).
 *
 * Written out as a tuple rather than derived from the records, which is the one place in this
 * package where duplication is deliberate. `ALL.map((s) => s.id)` gives `string[]`, and a
 * `StyleId` of `string` type-checks nothing: a consumer can write `"flat-vector"` for
 * `"flat_vector"` and hear about it only if something happens to re-parse through Zod.
 * `styles.test.ts` asserts this tuple equals the records exactly, so the duplication cannot
 * drift — the test is what buys the type.
 *
 * It lives in `types.ts`, not `index.ts`, so each group file can type its own records against
 * it without importing the index that assembles them.
 */
export const STYLE_IDS = [
  // illustration (1–5)
  "hand_drawn_sketch",
  "doodle",
  "flat_vector",
  "comic_strip",
  "isometric",
  // animation (6–12)
  "anim_2d",
  "anim_3d",
  "whiteboard",
  "motion_graphics",
  "kinetic_typography",
  "stop_motion",
  "parallax_25d",
  // diagram (13–19)
  "flowchart",
  "mind_map",
  "system_architecture",
  "sequence",
  "hierarchy_tree",
  "venn",
  "journey_map",
  // graphics and data (20–24)
  "infographic",
  "data_viz",
  "timeline",
  "dashboard",
  "before_after",
  // interactive (25–28)
  "interactive_simulation",
  "step_interactive",
  "interactive_3d_model",
  "ar_vr",
  // realistic (29–30)
  "photorealistic_cinematic",
  "mixed_media",
  // bonus (31–35)
  "animated_architecture",
  "animated_flowchart",
  "animated_infographic",
  "exploded_3d",
  "hybrid_storytelling",
] as const;
export type StyleId = (typeof STYLE_IDS)[number];

/**
 * The style used when none was chosen and when a model writes one we do not recognise.
 *
 * `flat_vector` because it is the neutral one: `renderer: "svg"` and `phase1: "scene"`, so it
 * draws on the path Phase 1 actually ships, and its `bestFor` says "most science topics".
 */
export const DEFAULT_STYLE: StyleId = "flat_vector";

export interface StyleRecord {
  id: StyleId;
  group: StyleGroup;
  /** Shown in the picker, in the lesson's own language. */
  label: Localized;
  renderer: Renderer;
  layout: LayoutId | null;
  honesty: Honesty;
  /** Required whenever `honesty` is not "true": what the student is really getting. */
  note?: Localized;
  interaction: Interaction;
  zoom: ZoomKind;
  phase1: Phase1Path;
  /**
   * Up to 6 short English hints about the topics this style suits. Only `{id, group, bestFor}`
   * is sent to the planner when the style is "auto" (E2), which keeps that prefix small
   * enough to cache.
   */
  bestFor: readonly string[];
  /**
   * How the picture should LOOK, for the model that draws it. English, prompt input only,
   * never UI copy — the same contract as `bestFor`, and the reason neither is `Localized`.
   *
   * This field exists because without it the 35 styles differ in name and nothing else.
   * `bestFor` answers "which topics suit this style"; on the HTML path the only thing telling
   * `doodle` from `flat_vector` in the prompt would be the word "doodle", and 35 styles would
   * render as one style with 35 names — E1 and E5 satisfied on paper by a product the contact
   * sheet would expose. So it states stroke, fill, palette discipline and composition, and
   * what the style must NOT do.
   */
  direction: string;
}

/** The cap on `direction`, asserted per record: long enough to direct, short enough to read. */
export const MAX_DIRECTION_CHARS = 160;
