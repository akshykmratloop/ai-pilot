/**
 * Reads a tokenised line against the §3.1 table: what kind of line is it, and do its arguments fit?
 *
 * This module decides MEANING by position, which is the other half of the tokeniser's refusal to
 * guess (G8). A bare `y` is an id in one slot and a colour in the next, and only the spec says
 * which slot this is.
 */

import {
  COMMANDS,
  ORBIT_AXES,
  PATCH_COMMANDS,
  STENCILS,
  VERBS,
  type CommandSpec,
  type Slot,
  type VerbSpec,
} from "./commandTable";
import { isIdToken, isPaletteToken, type Token } from "./tokens";

export type LineKind =
  | { kind: "node"; command: string; spec: CommandSpec }
  | { kind: "verb"; verb: string; spec: VerbSpec }
  | { kind: "patch"; op: string }
  | { kind: "unknown" };

/**
 * `flow` is both a Layout command and a Verb (G1). The token after the id decides: a QUOTED STRING
 * makes it the layout (`flow wc "A|B|C"`), anything else makes it the verb (`flow t1 y`).
 *
 * Resolved on the quote flag rather than on "does it contain a pipe", because a one-node layout
 * `flow wc "Start"` has no pipe and a colour token is never quoted.
 */
function resolveFlow(tokens: readonly Token[]): LineKind {
  const argument = tokens[2];
  if (argument !== undefined && argument.kind === "string") {
    const spec = COMMANDS.get("flow");
    return spec === undefined ? { kind: "unknown" } : { kind: "node", command: "flow", spec };
  }
  const verb = VERBS.get("flow");
  return verb === undefined ? { kind: "unknown" } : { kind: "verb", verb: "flow", spec: verb };
}

/** Classifies a line by its first token. Never throws; an unrecognised head is `unknown`. */
export function classifyLine(tokens: readonly Token[]): LineKind {
  const head = tokens[0];
  if (head === undefined || head.kind !== "word") return { kind: "unknown" };

  const name = head.value.toLowerCase();
  if (name === "flow") return resolveFlow(tokens);
  if (PATCH_COMMANDS.has(name)) return { kind: "patch", op: name };

  const verb = VERBS.get(name);
  if (verb !== undefined) return { kind: "verb", verb: name, spec: verb };

  const command = COMMANDS.get(name);
  if (command !== undefined) return { kind: "node", command: name, spec: command };

  return { kind: "unknown" };
}

/** `arr`'s from/to: an id, or a bare `x,y` pair (G12). A forward reference here is legal. */
function isAnchor(token: Token): boolean {
  if (token.kind === "number") return false;
  if (token.kind !== "word") return false;
  if (isIdToken(token.value)) return true;
  const pair = token.value.split(",");
  return pair.length === 2 && pair.every((part) => /^-?\d+(\.\d+)?$/.test(part));
}

function isGlyph(token: Token): boolean {
  if (token.kind === "string") return [...token.value].length >= 1;
  if (token.kind !== "word") return false;
  if (STENCILS.includes(token.value as (typeof STENCILS)[number])) return true;
  // Exactly one emoji grapheme; a bare word that is not a stencil is not a glyph (G13).
  return /^\p{Extended_Pictographic}$/u.test(token.value);
}

/** Does one token satisfy one slot? */
export function fitsSlot(token: Token, slot: Slot, keywords?: readonly string[]): boolean {
  switch (slot) {
    case "number":
      return token.kind === "number";
    case "string":
      return token.kind === "string";
    case "color":
      return token.kind === "word" && isPaletteToken(token.value);
    case "ref":
      return token.kind === "word" && isIdToken(token.value);
    case "anchor":
      return isAnchor(token);
    case "glyph":
      return isGlyph(token);
    case "keyword":
      return (
        token.kind === "word" &&
        (keywords === undefined || keywords.includes(token.value.toLowerCase()))
      );
  }
}

/** Tokens that modify a line rather than fill a slot, and so never count toward arity. */
export function isModifier(token: Token): boolean {
  return (
    token.kind === "cue" ||
    token.kind === "delay" ||
    token.kind === "duration" ||
    token.kind === "loop" ||
    token.kind === "option"
  );
}

export type ArityCheck = { ok: true } | { ok: false; detail: string };

/**
 * Checks a slot sequence against the argument tokens.
 *
 * Optional tail slots are what make `box a 1 2 3 4` and `box a 1 2 3 4 "label" y` both legal, so the
 * check is "at least `required`, at most `slots.length`, and every present token fits its slot" —
 * not an exact length match.
 */
export function checkSlots(
  args: readonly Token[],
  spec: Pick<CommandSpec, "slots" | "required" | "repeat" | "keywords">,
): ArityCheck {
  if (args.length < spec.required) {
    return {
      ok: false,
      detail: `expected at least ${spec.required} arguments, got ${args.length}`,
    };
  }
  if (spec.repeat === undefined && args.length > spec.slots.length) {
    return { ok: false, detail: `expected at most ${spec.slots.length} arguments` };
  }

  for (const [index, token] of args.entries()) {
    const slot = spec.slots[index] ?? spec.repeat;
    if (slot === undefined) return { ok: false, detail: `unexpected argument at ${index}` };
    if (!fitsSlot(token, slot, index === 0 ? spec.keywords : undefined)) {
      return { ok: false, detail: `argument ${index} is not a ${slot}` };
    }
  }
  return { ok: true };
}

/**
 * Checks a verb's arguments, including `orbit`'s two whole forms (G14).
 *
 * `orbit cam3 <axis> <speed>` is selected by the TARGET, not by an argument, because `cam3` is a
 * literal in the target slot. The object form additionally accepts three tokens with the centre
 * omitted, which is unambiguous because a centre-id is never a number.
 */
export function checkVerbSlots(target: string, args: readonly Token[], spec: VerbSpec): ArityCheck {
  if (spec.alt !== undefined && target === spec.alt.target) {
    return checkSlots(args, { ...spec.alt, keywords: ORBIT_AXES });
  }

  if (spec.optionalRef === true && args.length === spec.required - 1) {
    // The centre was omitted: validate the remaining slots, which are the numeric tail.
    return checkSlots(args, { slots: spec.slots.slice(1), required: spec.required - 1 });
  }

  return checkSlots(args, spec);
}

/** Splits a line's tokens into its id, its slot arguments and its modifiers. */
export interface LineParts {
  id: string | null;
  /** For `3d`, the primitive that preceded the id; null otherwise. */
  keyword: string | null;
  args: Token[];
  modifiers: Token[];
}

/**
 * Separates a line into the parts the builders need.
 *
 * `3d` is the one command whose id is not the first argument — §3.1 writes `3d sph <id> <x y z>`,
 * so the primitive is lifted out before the id is read. Without that the id of every 3D object
 * would be its primitive name, and every object in a scene would collide on `sph`.
 */
export function partsOf(
  tokens: readonly Token[],
  spec: Pick<CommandSpec, "hasId" | "idAfterKeyword">,
): LineParts {
  const body = tokens.slice(1);
  const modifiers = body.filter(isModifier);
  let slots = body.filter((token) => !isModifier(token));

  let keyword: string | null = null;
  if (spec.idAfterKeyword === true) {
    const first = slots[0];
    keyword = first !== undefined && first.kind === "word" ? first.value.toLowerCase() : null;
    slots = slots.slice(1);
  }

  if (spec.hasId === false) return { id: null, keyword, args: slots, modifiers };

  const head = slots[0];
  const id = head !== undefined && head.kind === "word" ? head.value : null;
  return { id, keyword, args: slots.slice(1), modifiers };
}

export type NodeCheck = { ok: true; parts: LineParts } | { ok: false; detail: string };

/**
 * Splits and validates a node line in one call — the parser's only entry point for one.
 *
 * Two steps rather than one would be a step the caller can forget, and the first draft forgot
 * exactly this: `partsOf` lifts `3d`'s primitive out of the arguments, so `checkSlots` never saw it
 * and `3d blob earth 0 0 0 4` was accepted with an invented primitive. A keyword that was lifted is
 * checked here; a keyword still sitting in slot 0 (`chart`, `sim`, `light`, `env`, `post`) is
 * checked by `checkSlots` as before.
 */
export function checkNode(tokens: readonly Token[], spec: CommandSpec): NodeCheck {
  const parts = partsOf(tokens, spec);

  if (spec.idAfterKeyword === true) {
    const allowed = spec.keywords;
    if (parts.keyword === null || (allowed !== undefined && !allowed.includes(parts.keyword))) {
      return { ok: false, detail: `"${parts.keyword ?? ""}" is not a known variant` };
    }
  }

  if (spec.hasId !== false && parts.id !== null && !isIdToken(parts.id)) {
    return { ok: false, detail: `"${parts.id}" is not a valid id` };
  }
  if (spec.hasId !== false && parts.id === null) {
    return { ok: false, detail: "missing id" };
  }

  const arity = checkSlots(parts.args, spec);
  return arity.ok ? { ok: true, parts } : { ok: false, detail: arity.detail };
}
