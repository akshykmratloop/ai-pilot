/**
 * Reading the VALUES out of one validated line: its strings, colour, anchors, glyph and numbers.
 *
 * Split from `entries.ts` for the 200-line cap, and the seam is a real one — everything here is a
 * pure function of the slot mapping `checkSlots` produced, while `entries.ts` decides what to append
 * to the document. Three defects that shipped in slice 1 lived in exactly this layer, all because
 * the node builder re-guessed slot positions instead of reading the walk's own answer.
 */

import type { Slot } from "./commandTable";
import { BOUNDS, clampNumber, type Repair } from "./sceneGraph";
import { boundLabel } from "./text";
import type { Token } from "./tokens";

/** Just the part of the parser state these helpers append to. */
export interface RepairSink {
  repairs: Repair[];
}

/**
 * Bounds every quoted string on a line, recording truncations and strips as repairs.
 *
 * The cap is the COMMAND's, not a single label cap (G10). A chart's data and a layout's node list
 * get 400 graphemes, a `path` 600, a `tex` 200; capping all of them at a label's 60 would cut the
 * tail off a five-item flow and the last data points off a chart, which reads as the model having
 * omitted them rather than as a truncation.
 */
export function boundStrings(
  state: RepairSink,
  args: readonly Token[],
  line: number,
  cap: number,
): Token[] {
  return args.map((token) => {
    if (token.kind !== "string") return token;
    const bounded = boundLabel(token.value, cap);
    if (bounded.truncated) {
      state.repairs.push({ line, kind: "truncated", detail: `string cut to ${cap}` });
    }
    if (bounded.stripped) {
      state.repairs.push({ line, kind: "invisible_stripped", detail: "label held invisibles" });
    }
    return { kind: "string", value: bounded.text };
  });
}

/**
 * Reads the token that filled a named slot, from the mapping `checkSlots` produced.
 *
 * This replaces a `slots.indexOf(kind)` lookup against the RAW argument list, which was wrong
 * whenever an optional slot was omitted: `arr l2 co2 leaf d` has three arguments and `arr`'s colour
 * slot is index 3, so the colour was read from `args[3]` — undefined — and silently lost. Three of
 * the four arrows in §3.1's own plants scene, and every `circ` written without a label, drew in the
 * fallback chalk instead of the colour the model asked for. Only the slot walk knows where a token
 * landed, so only its output may be indexed.
 */
function slotValue(
  filled: readonly (Token | null)[],
  slots: readonly Slot[],
  kind: Slot,
): Token | null {
  const index = slots.indexOf(kind);
  return index < 0 ? null : (filled[index] ?? null);
}

export function wordAt(
  filled: readonly (Token | null)[],
  slots: readonly Slot[],
  kind: Slot,
): string | null {
  const token = slotValue(filled, slots, kind);
  return token !== null && token.kind === "word" ? token.value : null;
}

/** Every token that filled an `anchor` slot, in slot order — `arr`'s from and to (G12). */
export function anchorsOf(filled: readonly (Token | null)[], slots: readonly Slot[]): string[] {
  const anchors: string[] = [];
  for (const [index, slot] of slots.entries()) {
    if (slot !== "anchor") continue;
    const token = filled[index];
    if (token !== null && token !== undefined && token.kind === "word") anchors.push(token.value);
  }
  return anchors;
}

/** `ico`'s glyph is a stencil word or a quoted emoji, so it can arrive as either token kind. */
export function glyphOf(filled: readonly (Token | null)[], slots: readonly Slot[]): string | null {
  const token = slotValue(filled, slots, "glyph");
  if (token === null) return null;
  return token.kind === "word" || token.kind === "string" ? token.value : null;
}

/**
 * Clamps a coordinate or size into the canvas it belongs to, reporting what it moved.
 *
 * §3.1 lists "numbers clamped" as one of the four tolerance properties, and slice 1 shipped
 * `clampNumber` with unit tests and **no caller** — so `box a 999 999 500 500` reached the renderer
 * at nine times the canvas width and drew nothing visible. A non-finite value is rejected rather
 * than clamped (clamping NaN yields NaN, clamping Infinity yields the bound, and both would be
 * drawn), which makes it the one numeric problem that fails the whole line.
 */
export function clampNumbers(
  state: RepairSink,
  numbers: readonly number[],
  line: number,
  spatial: boolean,
): number[] | null {
  const limit = spatial ? BOUNDS.world : Math.max(BOUNDS.canvasWidth, BOUNDS.canvasHeight);
  const floor = spatial ? -BOUNDS.world : -limit;
  const out: number[] = [];
  let moved = false;
  for (const value of numbers) {
    const clamped = clampNumber(value, floor, limit);
    if (clamped === null) return null;
    if (clamped !== value) moved = true;
    out.push(clamped);
  }
  if (moved) {
    state.repairs.push({ line, kind: "clamped", detail: `a number fell outside ±${limit}` });
  }
  return out;
}
