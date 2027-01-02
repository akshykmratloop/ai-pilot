/**
 * The one place a verb's target is resolved.
 *
 * Split out of `render.ts` for the 200-line cap, but the reason it is ONE place is the point: the
 * clock takes `ResolvedVerb[]` and never the node Map plus a raw `SceneVerb`, so the four edges
 * below are decided here and nowhere else. Resolving them again inside the tween core would be two
 * validators of one thing — the defect shape this slice exists to stop repeating.
 *
 * Runs AFTER every node is drawn. G12 lets `pulse leaf` precede `ico leaf`, exactly as it lets an
 * arrow name a target declared later, so an inline check would report a verb written above its own
 * node as having no target.
 */

import { ORBIT_AXES } from "./commandTable";
import { CANVAS_CENTRE } from "./geometry";
import type { RenderedNode, ResolvedVerb, Unrendered } from "./render";
import type { SceneEntry, SceneVerb } from "./sceneGraph";

/** `orbit`'s target when the camera is what orbits — 3D, so task 2.4 owns it, not this slice. */
const CAMERA_TARGET = "cam3";

/**
 * A verb may address a child as `id.member` (G2), and §3.1's second worked scene does (`hi wc.0`).
 *
 * No layout command draws a child until 1.8b, so there is nothing for a dotted target to name. It
 * is reported rather than silently ignored, which is what tells 1.8b that the channel is waiting.
 */
function isDotted(target: string): boolean {
  return target.includes(".");
}

/**
 * `orbit <id> [centre-id] <r> <speed>`: the centre is optional.
 *
 * `commandTable.ts` documents the omitted centre as "the scene origin", which is literally (0,0) —
 * the TOP-LEFT corner on a y-down canvas, so an orbit about it would swing a quarter of the shape
 * off-board. Read as the canvas centre instead, and pinned by a test, because a default nobody can
 * see is worse than one that is wrong on purpose.
 */
function orbitCentre(
  verb: SceneVerb,
  nodes: ReadonlyMap<string, RenderedNode>,
): RenderedNode | null | undefined {
  const [first] = verb.args;
  if (first === undefined || first.kind !== "ref") return null;
  const named = nodes.get(first.id);
  return named ?? undefined;
}

function resolveOne(
  verb: SceneVerb,
  nodes: ReadonlyMap<string, RenderedNode>,
): ResolvedVerb | null {
  if (verb.target === CAMERA_TARGET || isDotted(verb.target)) return null;
  const target = nodes.get(verb.target);
  if (target === undefined) return null;
  // A node with no declared geometry has no rotation origin, so a verb that turns or scales it has
  // no meaning. `path` is the case (`geometry.ts` returns null for free path data).
  if (target.centre === null && needsCentre(verb.verb)) return null;
  if (verb.verb !== "orbit") return { verb, target, about: null };
  const about = orbitCentre(verb, nodes);
  // An orbit around a centre that was NAMED and never drew is a missing target, not a default.
  if (about === undefined) return null;
  return { verb, target, about };
}

/** Verbs that turn or scale a shape, and so cannot run without an origin. */
const NEEDS_CENTRE = ["spin", "pulse", "pop", "shake", "wave", "orbit"];

function needsCentre(name: string): boolean {
  return NEEDS_CENTRE.includes(name);
}

/**
 * Binds every verb to the node it addresses, reporting the rest as `no_target`.
 *
 * Mutates `unrendered` the way `drawNode` does, so one list carries every reason a line produced
 * nothing — a verb that names a missing node and a command with no renderer are the same kind of
 * fact to whoever reads the report.
 */
export function resolveVerbs(
  entries: readonly SceneEntry[],
  nodes: ReadonlyMap<string, RenderedNode>,
  unrendered: Unrendered[],
): readonly ResolvedVerb[] {
  const resolved: ResolvedVerb[] = [];
  for (const entry of entries) {
    if (entry.entry !== "verb") continue;
    const one = resolveOne(entry, nodes);
    if (one === null) {
      unrendered.push({ line: entry.line, command: entry.verb, reason: "no_target" });
      continue;
    }
    resolved.push(one);
  }
  return resolved;
}

/** Where an `orbit` turns, once its optional centre has been resolved. */
export function orbitPivot(resolved: ResolvedVerb): { x: number; y: number } {
  return resolved.about?.centre ?? CANVAS_CENTRE;
}

/**
 * The preset's default enter, for every drawn node the scene gave no verb of its own (D7).
 *
 * **Kept out of `unrendered`, deliberately.** That list says which of the MODEL's lines produced
 * nothing, and an engine-chosen enter has no line to name: reporting `pop` on a `path` as
 * `no_target` would blame the author for a default they never wrote, and the repair path reads that
 * list. So a node the enter cannot animate is skipped in silence — the node is already drawn and
 * correct, it simply does not move.
 *
 * Suppression is by DECLARED target rather than by resolution outcome: if the author wrote a verb
 * for a node, that is their arrival, whether or not this renderer could bind it. One rule, readable
 * off the document.
 */
export function enterVerbs(
  entries: readonly SceneEntry[],
  nodes: ReadonlyMap<string, RenderedNode>,
  enterVerb: string,
): readonly ResolvedVerb[] {
  const spokenFor = new Set<string>();
  for (const entry of entries) if (entry.entry === "verb") spokenFor.add(entry.target);

  const entered: ResolvedVerb[] = [];
  for (const [id, target] of nodes) {
    if (spokenFor.has(id)) continue;
    if (target.centre === null && needsCentre(enterVerb)) continue;
    entered.push({ verb: enterFor(enterVerb, id), target, about: null });
  }
  return entered;
}

/**
 * The synthetic verb an enter runs as: no cue, no delay, no loop, the clock's default duration.
 *
 * `line: 0` is the same "not attributable to a scene line" convention `render_error` uses, so
 * anything that later reports on a verb cannot mistake an enter for something the model wrote.
 */
function enterFor(verb: string, target: string): SceneVerb {
  return {
    line: 0,
    verb,
    target,
    args: [],
    cue: null,
    delaySeconds: null,
    durationSeconds: null,
    loop: false,
  };
}

export { ORBIT_AXES };
