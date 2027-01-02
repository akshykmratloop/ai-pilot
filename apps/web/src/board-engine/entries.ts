/**
 * Builds one `SceneEntry` from one validated line, and records what it had to fix.
 *
 * Split from `parser.ts`, which orchestrates: lines in, dispatch, result out. The split is the
 * 200-line cap again, and this is the seam that leaves both halves coherent — everything here takes
 * a `State` and appends to it, everything there decides which of these to call.
 */

import { checkNode, checkVerbSlots, partsOf, type LineParts, type NodeCheck } from "./commands";
import type { CommandSpec, VerbSpec } from "./commandTable";
import { cueFor, openScope, type CueScope } from "./cues";
import { CAPS, objectCountOf, type Repair, type SceneEntry, type Skip } from "./sceneGraph";
import { boundLabel } from "./text";
import type { Token } from "./tokens";

export interface State {
  entries: SceneEntry[];
  skipped: Skip[];
  repairs: Repair[];
  /**
   * Declared ids. A `Map`, never a plain object: G3's pattern rejects `__proto__` but `constructor`
   * and `prototype` are letter-initial and inside 12 characters, so an object here would let a
   * model-chosen id reach `Object.prototype`.
   */
  ids: Map<string, number>;
  scope: CueScope;
  preset: string;
  caption: string | null;
  verbCount: number;
}

export function skip(
  state: State,
  line: number,
  reason: Skip["reason"],
  code: string,
  detail: string,
) {
  state.skipped.push({ line, reason, code, detail });
}

export function setScope(state: State, cue: Parameters<typeof openScope>[0]) {
  state.scope = openScope(cue);
}

/** The `S <preset> <lang>` header, and any later `S` that restyles in place. */
export function applyHeader(
  state: State,
  tokens: readonly Token[],
  line: number,
  itemPreset: string,
  presets: ReadonlySet<string>,
) {
  const next = tokens[1];
  if (next === undefined || next.kind !== "word") {
    skip(state, line, "malformed", "bad_header", "S needs a preset");
    return;
  }
  // An unrecognised preset keeps the one already in force rather than becoming it: the renderer has
  // no `StyleRecord` for it, and drawing in the last known style beats drawing nothing.
  if (!presets.has(next.value)) {
    const detail = `unknown preset "${next.value}", kept "${state.preset}"`;
    state.repairs.push({ line, kind: "header_mismatch", detail });
    return;
  }

  state.preset = next.value;
  state.entries.push({ entry: "patch", line, op: "restyle", preset: next.value });
  if (line === 1 && next.value !== itemPreset) {
    // Reported, never silently preferred: `board.ts` promises the item's `style` is what the
    // classroom's style control reads, so the producer reconciles the two rather than the parser
    // picking a winner behind the control's back.
    state.repairs.push({
      line,
      kind: "header_mismatch",
      detail: `header "${next.value}" disagrees with the item's "${itemPreset}"`,
    });
  }
}

/**
 * Bounds every quoted string on a line, recording truncations and strips as repairs.
 *
 * The cap is the COMMAND's, not a single label cap (G10). A chart's data and a layout's node list
 * get 400 graphemes, a `path` 600, a `tex` 200; capping all of them at a label's 60 would cut the
 * tail off a five-item flow and the last data points off a chart, which reads as the model having
 * omitted them rather than as a truncation.
 */
function boundStrings(state: State, args: readonly Token[], line: number, cap: number): Token[] {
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
 * The colour, read from the slot the spec DECLARES as the colour slot.
 *
 * Not "the first bare word": `arr a1 sun leaf` has two bare words before any colour, and taking the
 * first would paint every arrow in whatever its source object is called — which, for the one-letter
 * palette ids of G8, is sometimes itself a valid colour and so would pass unnoticed.
 */
function colorOf(args: readonly Token[], slots: readonly string[]): string | null {
  const index = slots.indexOf("color");
  if (index < 0) return null;
  const token = args[index];
  return token !== undefined && token.kind === "word" ? token.value : null;
}

function inlineCue(modifiers: readonly Token[]) {
  const cue = modifiers.find((token) => token.kind === "cue");
  return cue !== undefined && cue.kind === "cue" ? cue.cue : null;
}

function optionsOf(modifiers: readonly Token[]): Record<string, string> {
  return Object.fromEntries(
    modifiers.filter((token) => token.kind === "option").map((token) => [token.key, token.value]),
  );
}

function overCap(state: State, spec: CommandSpec): boolean {
  const counts = objectCountOf(state.entries);
  return spec.family === "object3d"
    ? counts.spatial >= CAPS.objects3d
    : counts.flat >= CAPS.objects2d;
}

function pushNode(
  state: State,
  parts: LineParts,
  line: number,
  command: string,
  spec: CommandSpec,
) {
  const bounded = boundStrings(state, parts.args, line, spec.stringCap ?? CAPS.label);
  if (command === "cap") {
    const first = bounded[0];
    state.caption = first !== undefined && first.kind === "string" ? first.value : null;
  }
  if (parts.id !== null) state.ids.set(parts.id, line);

  state.entries.push({
    entry: "node",
    line,
    family: spec.family,
    command,
    // A command with no id of its own still needs a handle for the renderer; it is not registered
    // in `ids`, so it cannot collide with anything a later line declares.
    id: parts.id ?? `${command}_${line}`,
    numbers: bounded.filter((token) => token.kind === "number").map((token) => token.value),
    strings: bounded.filter((token) => token.kind === "string").map((token) => token.value),
    color: colorOf(bounded, spec.slots),
    options: optionsOf(parts.modifiers),
    cue: cueFor(state.scope, inlineCue(parts.modifiers)),
  });
}

export function addNode(
  state: State,
  tokens: readonly Token[],
  line: number,
  command: string,
  spec: CommandSpec,
) {
  const checked: NodeCheck = checkNode(tokens, spec);
  if (!checked.ok) {
    skip(state, line, "malformed", "bad_arguments", checked.detail);
    return;
  }
  if (overCap(state, spec)) {
    skip(state, line, "malformed", "cap_objects", "object cap reached");
    return;
  }
  const { id } = checked.parts;
  if (id !== null && state.ids.has(id)) {
    skip(state, line, "malformed", "duplicate_id", `"${id}" is already declared`);
    return;
  }
  pushNode(state, checked.parts, line, command, spec);
}

function secondsOf(modifiers: readonly Token[], kind: "delay" | "duration"): number | null {
  const found = modifiers.find((token) => token.kind === kind);
  return found !== undefined && (found.kind === "delay" || found.kind === "duration")
    ? found.seconds
    : null;
}

export function addVerb(
  state: State,
  tokens: readonly Token[],
  line: number,
  verb: string,
  spec: VerbSpec,
) {
  const { id, args, modifiers } = partsOf(tokens, {});
  if (id === null) {
    skip(state, line, "malformed", "missing_target", `${verb} needs a target`);
    return;
  }
  const arity = checkVerbSlots(id, args, spec);
  if (!arity.ok) {
    skip(state, line, "malformed", "bad_arguments", arity.detail);
    return;
  }
  if (state.verbCount >= CAPS.verbs) {
    skip(state, line, "malformed", "cap_verbs", "verb cap reached");
    return;
  }

  state.verbCount += 1;
  state.entries.push({
    entry: "verb",
    line,
    verb,
    target: id,
    args: args.map((token) =>
      token.kind === "number"
        ? ({ kind: "number", value: token.value } as const)
        : ({ kind: "ref", id: token.kind === "word" ? token.value : "" } as const),
    ),
    cue: cueFor(state.scope, inlineCue(modifiers)),
    delaySeconds: secondsOf(modifiers, "delay"),
    durationSeconds: secondsOf(modifiers, "duration"),
    loop: modifiers.some((token) => token.kind === "loop"),
  });
}

export function addPatch(state: State, tokens: readonly Token[], line: number, op: string) {
  if (op === "clr") {
    state.entries.push({ entry: "patch", line, op: "clr" });
    return;
  }

  const { id, modifiers } = partsOf(tokens, {});
  if (id === null) {
    skip(state, line, "malformed", "missing_target", `${op} needs an id`);
    return;
  }
  if (op === "del") {
    // The id is FREED rather than kept, so re-adding it afterwards is legal (G16). `del` is a
    // timeline entry, so the node is still drawn before this point in the animation.
    state.ids.delete(id);
    state.entries.push({ entry: "patch", line, op: "del", id });
    return;
  }
  state.entries.push({ entry: "patch", line, op: "mod", id, options: optionsOf(modifiers) });
}
