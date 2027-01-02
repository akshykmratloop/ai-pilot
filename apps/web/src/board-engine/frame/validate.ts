/**
 * Hand validation for everything the parent sends into the frame.
 *
 * By hand, not by Zod: the frame has no Zod and `bundle.test.ts` asserts there never will be
 * (§3.11's 120 KB gzip budget). That makes this the trust boundary on the inbound side, so it is
 * written to be read — one predicate per shape, no clever generics — and every bound is a literal
 * with the reason beside it.
 *
 * It DROPS rather than throws. An exception in the frame's message handler kills the board for the
 * rest of the class, which turns a malformed message into a blank board for every later step.
 */

import { CAPS } from "../sceneGraph";

/**
 * The protocol's own bound on scene text (`MAX_SCENE_TEXT_CHARS`), hardcoded.
 *
 * Hardcoded because importing `@aipilot/protocol` here would pull Zod into the frame bundle, which
 * `importHygiene.test.ts` forbids. `frame/constants.pin.test.ts` asserts this equals the protocol's
 * value, which is the `tokens.drift.test.ts` pattern: a copy is allowed when a test proves it is
 * still a copy.
 */
export const MAX_SCENE_TEXT_CHARS = 6_000;

/** `MAX_BRIDGE_MESSAGE_BYTES`, hardcoded for the same reason and pinned by the same test. */
export const MAX_BRIDGE_MESSAGE_BYTES = 32 * 1024;

/** A generous ceiling on the style catalog, so a malformed list cannot become a memory problem. */
const MAX_CATALOG_ENTRIES = 64;

export interface RenderCommand {
  type: "render";
  visualId: string;
  scene: string;
  preset: string;
  lang: string;
  htmlLang: string;
  dir: "ltr" | "rtl";
  fontFloorPx: number;
  presets: string[];
  langs: string[];
}

export type FrameCommand =
  | RenderCommand
  | { type: "reduced_motion"; on: boolean }
  | { type: "pause" }
  | { type: "resume" }
  /**
   * "Every sentence cue up to `index` has now fired."
   *
   * Catch-up rather than an edge, because narration does not wait for the picture: a scene that
   * lands during sentence 2 must still run its `@s0` and `@s1` verbs. `clock.ts` owns that reading;
   * this side only has to let the number through.
   */
  | { type: "cue"; index: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function boundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max;
}

function boundedNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function idList(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_CATALOG_ENTRIES) {
    return false;
  }
  return value.every((entry) => boundedString(entry, 1, 64));
}

/**
 * A language tag that is safe to write into a DOM attribute.
 *
 * Shape-checked rather than membership-checked, because the registry lives in the parent: the
 * engine must not hold a second copy of it (that is why `htmlLang` travels on the message at all).
 * What this rules out is anything that is not a language tag — which is what "never written through
 * from an unchecked string" has to mean on this side of the bridge.
 */
function isLanguageTag(value: unknown): value is string {
  return boundedString(value, 2, 35) && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/.test(value);
}

/** False for anything oversized or unmeasurable; see `messages.ts` for why the cap is 32 KB. */
export function isWithinSizeCap(data: unknown): boolean {
  try {
    const json = JSON.stringify(data);
    if (typeof json !== "string") return false;
    // `Blob` would be lighter but is not available in every context the bundle is evaluated in
    // (`bundle.test.ts` runs it in a bare VM); `TextEncoder` is, and is referenced only here.
    return new TextEncoder().encode(json).length <= MAX_BRIDGE_MESSAGE_BYTES;
  } catch {
    return false;
  }
}

/**
 * Builds the command field by field, rather than narrowing the incoming object and returning it.
 *
 * The difference matters: a narrowed payload carries every extra property the sender put on it into
 * the engine, where the next reader has no reason to expect them. What is returned here is only what
 * was asked for and checked.
 */
function renderCommandFrom(data: Record<string, unknown>): RenderCommand | null {
  const { visualId, scene, preset, lang, htmlLang, dir, fontFloorPx, presets, langs } = data;
  if (
    !boundedString(visualId, 1, 64) ||
    !boundedString(scene, 1, MAX_SCENE_TEXT_CHARS) ||
    !boundedString(preset, 1, 64) ||
    !boundedString(lang, 1, 16) ||
    !isLanguageTag(htmlLang) ||
    (dir !== "ltr" && dir !== "rtl") ||
    // A floor of 0 would silently disable R4 rather than fail, so the minimum is 1.
    !boundedNumber(fontFloorPx, 1, 200) ||
    !idList(presets) ||
    !idList(langs)
  ) {
    return null;
  }
  return {
    type: "render",
    visualId,
    scene,
    preset,
    lang,
    htmlLang,
    dir,
    fontFloorPx,
    presets,
    langs,
  };
}

/** Returns the command, or `null` for anything unknown, malformed or oversized. */
export function parseCommand(data: unknown): FrameCommand | null {
  if (!isRecord(data) || !isWithinSizeCap(data)) return null;
  switch (data.type) {
    case "render":
      return renderCommandFrom(data);
    case "reduced_motion":
      return typeof data.on === "boolean" ? { type: "reduced_motion", on: data.on } : null;
    case "pause":
      return { type: "pause" };
    case "resume":
      return { type: "resume" };
    case "cue":
      // `CAPS.maxSentenceCue` rather than a fourth literal: this bound is already in the engine, so
      // importing it costs no bytes (`sceneGraph.ts` is in the bundle) and cannot drift.
      return Number.isInteger(data.index) && boundedNumber(data.index, 0, CAPS.maxSentenceCue)
        ? { type: "cue", index: data.index }
        : null;
    default:
      return null;
  }
}
