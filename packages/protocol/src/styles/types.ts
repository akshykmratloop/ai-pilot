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

export interface StyleRecord {
  id: string;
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
}
