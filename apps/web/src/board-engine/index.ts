/**
 * The board engine's public surface — and the entry point `board.iife.js` is bundled from.
 *
 * Everything the sandboxed frame needs and nothing it does not. The frame has no Zod (§3.11's
 * 120 KB gzip budget), so the valid preset and language sets arrive as parser OPTIONS from the
 * parent rather than being imported here; `importHygiene.test.ts` is what holds that line.
 *
 * Type-only re-exports cost no bytes: esbuild erases them, which `bundle.test.ts` relies on when it
 * measures what this barrel actually pulls in.
 */

export { parseScene, type ParseOptions, type SceneInput } from "./parser";
export { render, restyle, DEFAULT_FONT_FLOOR_UNITS } from "./render";
export type {
  RenderOptions,
  RenderResult,
  RenderedNode,
  ResolvedVerb,
  RestyleMode,
  RestyleOutcome,
  Unrendered,
  UnrenderedReason,
} from "./render";
export { presetFor, DRAWN_PRESETS, NOT_YET_DRAWN, FALLBACK_PRESET } from "./presets/index";
export type { BoardPreset } from "./presets/types";
export { BOUNDS, CAPS } from "./sceneGraph";
export type {
  Cue,
  ParseResult,
  Repair,
  SceneDoc,
  SceneEntry,
  SceneNode,
  SceneVerb,
  Skip,
  VerbArg,
} from "./sceneGraph";
export { boundLabel, cleanLabel, graphemeCount } from "./text";
export { connect } from "./frame/client";
export { LOOP_CAP_SECONDS, DEFAULT_DURATION_SECONDS } from "./tween/clock";
export { startClock, PAUSED_CLASS, REDUCED_MOTION_ON } from "./tween/driver";
export type { Clock, DriverWindow } from "./tween/driver";
export { SHIPPED_VERBS } from "./tween/verbs";
