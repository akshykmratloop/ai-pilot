/**
 * What each verb writes at a given progress. Pure functions of (node, t); the clock owns time.
 *
 * Twelve of §3.1's fifteen verbs. `morph` needs a second shape's path, `count` needs per-language
 * numerals (`LanguageCore.numerals`, the field Part 4's C5 amendment says must be consumed or
 * removed) and `flow` needs a layout subtree nothing draws until 1.8b — which is why slice 4 already
 * left `flow` out of the scene prompt. A pin test asserts the twelve plus those three equal `VERBS`.
 */

import { lift, setAttr, setText } from "../dom";
import { CANVAS_CENTRE, round, type Point } from "../geometry";
import type { RenderedNode, ResolvedVerb } from "../render";
import { orbitPivot } from "../renderVerbs";
import type { VerbArg } from "../sceneGraph";
import { graphemeCount, graphemePrefix } from "../text";

/** How far a shake swings, and how much a pulse and a pop grow, in proportion. */
const SHAKE_UNITS = 1.5;
const PULSE_GROWTH = 0.08;
const POP_FROM = 0.6;
const WAVE_UNITS = 2;
/** `hi` thickens the stroke by this factor — visible without redrawing the shape. */
const HI_STROKE_FACTOR = 2.5;

/**
 * Composes a verb's transform with the placement transform already on the mark. **Verb on the LEFT.**
 *
 * SVG applies a transform list RIGHT TO LEFT, so the rightmost factor acts on the geometry first.
 * `renderers/svg.ts` places a stencil with `translate(x y) scale(s)`; writing
 * `"${base} ${verb}"` would therefore run the verb inside the stencil's unit space, where a
 * `pulse` about (80,58) has its centring translate multiplied by the `scale(40)` sitting to its left
 * — a 40× displacement that throws the icon clean off the board on every beat. With the verb on the
 * left it is applied AFTER placement, in parent space, and reduces to the base transform at rest.
 *
 * This is the single arithmetic two review rounds found defects in, which is why it is one function
 * with its own tests rather than repeated inside twelve verbs.
 */
export function compose(verb: string, base: string | null): string {
  if (verb === "") return base ?? "";
  return base === null ? verb : `${verb} ${base}`;
}

/** A transform about a point, which SVG cannot express on its own. */
function about(centre: Point, inner: string): string {
  return `translate(${round(centre.x)} ${round(centre.y)}) ${inner} translate(${round(-centre.x)} ${round(-centre.y)})`;
}

/** Everything a node is made of. A transform or opacity verb moves the node, label included. */
function parts(node: RenderedNode): SVGElement[] {
  return node.label === null ? [...node.marks] : [...node.marks, node.label];
}

function writeTransform(node: RenderedNode, verb: string): void {
  for (const element of parts(node))
    setAttr(element, "transform", compose(verb, node.baseTransform));
}

function writeOpacity(node: RenderedNode, value: number): void {
  for (const element of parts(node)) setAttr(element, "opacity", round(value));
}

/** Eased both ends, so motion starts and stops rather than jerking. */
function smooth(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** 0 → 1 → 0, for the verbs that return to where they began. */
function there_and_back(t: number): number {
  return Math.sin(t * Math.PI);
}

export type VerbWriter = (node: RenderedNode, t: number) => void;

/**
 * The host's own stroke length, or null where it cannot give one.
 *
 * **Guarded, and the guard is the whole point.** Chromium throws
 * `InvalidStateError: This element is non-rendered element` from `getTotalLength()` on anything not
 * in a rendered tree, which includes a hidden frame and a `display:none` board. An unguarded call
 * inside the render path left every real board blank while every unit test passed, because jsdom
 * implements none of this — so the call lives here, at tick time when the element is attached, and
 * it falls back rather than throwing.
 */
function measuredLength(mark: SVGElement): number | null {
  const measurable = mark as SVGElement & { getTotalLength?: () => number };
  if (typeof measurable.getTotalLength !== "function") return null;
  try {
    const measured = measurable.getTotalLength();
    return Number.isFinite(measured) && measured > 0 ? measured : null;
  } catch {
    return null;
  }
}

/**
 * `draw` reveals a stroke by retracting its dash offset, and **degrades to `fade` without a length**.
 *
 * A dash offset on filled text or an emoji is a no-op, which would leave the node invisible for the
 * whole animation — worse than no reveal. `fade` is the honest fallback.
 *
 * The host's measurement is preferred over the declared estimate where it is available, because the
 * estimate cannot derive a stencil `ico`'s perimeter at all — it is path data in a unit box.
 */
const drawVerb: VerbWriter = (node, t) => {
  const first = node.marks[0];
  const length = first === undefined ? null : (measuredLength(first) ?? node.length);
  if (length === null) {
    writeOpacity(node, smooth(t));
    return;
  }
  const dash = round(length);
  for (const mark of node.marks) {
    setAttr(mark, "stroke-dasharray", dash);
    setAttr(mark, "stroke-dashoffset", round(dash * (1 - smooth(t))));
  }
  // The label is not stroked, so it fades in with the line it belongs to.
  if (node.label !== null) setAttr(node.label, "opacity", round(smooth(t)));
};

/**
 * Reveals text one GRAPHEME at a time: a split matra is requirement C3 happening in motion.
 *
 * The full string is remembered on the node the first time it runs, because the element's own
 * `textContent` is what the verb overwrites — reading it back on frame two would reveal the prefix
 * of a prefix and the text would never finish arriving.
 */
const FULL_TEXT = new WeakMap<Element, string>();

const typeVerb: VerbWriter = (node, t) => {
  const target = node.label ?? node.marks[0];
  if (target === undefined) return;
  let full = FULL_TEXT.get(target);
  if (full === undefined) {
    full = target.textContent ?? "";
    FULL_TEXT.set(target, full);
  }
  const total = graphemeCount(full);
  setText(target, graphemePrefix(full, Math.round(total * smooth(t))));
};

const WRITERS: ReadonlyMap<string, VerbWriter> = new Map<string, VerbWriter>([
  ["draw", drawVerb],
  ["type", typeVerb],
  ["fade", (node, t) => writeOpacity(node, smooth(t))],
  [
    "pop",
    (node, t) => {
      writeOpacity(node, smooth(t));
      const scale = POP_FROM + (1 - POP_FROM) * smooth(t);
      writeTransform(
        node,
        node.centre === null ? "" : about(node.centre, `scale(${round(scale)})`),
      );
    },
  ],
  [
    "spin",
    (node, t) => {
      if (node.centre === null) return;
      writeTransform(node, about(node.centre, `rotate(${round(360 * t)})`));
    },
  ],
  [
    "pulse",
    (node, t) => {
      if (node.centre === null) return;
      const scale = 1 + PULSE_GROWTH * there_and_back(t);
      writeTransform(node, about(node.centre, `scale(${round(scale)})`));
    },
  ],
  [
    "shake",
    (node, t) => {
      const dx = SHAKE_UNITS * Math.sin(t * Math.PI * 6) * (1 - t);
      writeTransform(node, `translate(${round(dx)} 0)`);
    },
  ],
  [
    "wave",
    (node, t) => {
      const dy = WAVE_UNITS * Math.sin(t * Math.PI * 2);
      writeTransform(node, `translate(0 ${round(dy)})`);
    },
  ],
  [
    "glow",
    (node, t) => {
      lift(parts(node));
      // Never to zero: a glow dims and brightens, it does not blink the node out of existence.
      writeOpacity(node, 0.55 + 0.45 * there_and_back(t));
    },
  ],
  [
    "hi",
    (node) => {
      lift(parts(node));
      // Restores the VARIABLE, never a number: `renderers/svg.ts` writes `var(--stroke-w)` so that a
      // look-level restyle is a few root writes, and a literal here would freeze this node's weight
      // against every later `S <preset>` line.
      for (const mark of node.marks) {
        setAttr(mark, "stroke-width", `calc(var(--stroke-w) * ${HI_STROKE_FACTOR})`);
      }
    },
  ],
]);

/**
 * `orbit <id> [centre-id] <r> <speed>`: the node circles a PIVOT, which is usually another node.
 *
 * The translate is `pivot + r·(cos, sin) − centre`, and the third term is the one that makes the
 * pivot mean anything. Without it the node circles wherever it happens to have been declared, so
 * `ico sun 80 50` + `ico earth 120 50` + `orbit earth sun 40 1` puts the earth at x = 160 on the
 * first frame — the far edge of a 160-unit canvas — and never goes near the sun. A node drawn at the
 * pivot cancels the term exactly, which is why the simplest case reads as though it were absent.
 */
function orbitWriter(args: readonly number[], pivot: Point): VerbWriter {
  const [radius = 0, speed = 1] = args;
  return (node, t) => {
    const { centre } = node;
    if (centre === null) return;
    const angle = 2 * Math.PI * speed * t;
    const dx = pivot.x + radius * Math.cos(angle) - centre.x;
    const dy = pivot.y + radius * Math.sin(angle) - centre.y;
    writeTransform(node, `translate(${round(dx)} ${round(dy)})`);
  };
}

/** Verbs whose arguments the clock passes through: a delta, or an orbit. */
export function argumentWriter(name: string, args: readonly number[]): VerbWriter | null {
  if (name === "move") {
    // RELATIVE, because `prompts/scene.ts` teaches `move <id> <dx> <dy>` — §3.1 writes `move(x y)`
    // and the engine's two number slots disambiguate neither, so the shipped prompt decides.
    const [dx = 0, dy = 0] = args;
    return (node, t) =>
      writeTransform(node, `translate(${round(dx * smooth(t))} ${round(dy * smooth(t))})`);
  }
  // The bare name carries no resolved centre, so it gets the documented default. `writerForVerb` is
  // the path that has one, and it is the path the driver takes.
  if (name === "orbit") return orbitWriter(args, CANVAS_CENTRE);
  return null;
}

function isNumberArg(arg: VerbArg): arg is { kind: "number"; value: number } {
  return arg.kind === "number";
}

/**
 * The writer for a RESOLVED verb — the driver's only entry point.
 *
 * Separate from `writerFor` for one reason: `ResolvedVerb.about` carries `orbit`'s centre node, and
 * until this function existed it had a producer (`renderVerbs.ts`, which also refuses an orbit whose
 * named centre never drew) and no consumer at all. That is the shape D6 refused to ship for
 * `cue_name`, and it would have been the same defect here, reached from the other direction.
 */
export function writerForVerb(resolved: ResolvedVerb): VerbWriter | null {
  const { verb } = resolved;
  // A `ref` argument names the orbit centre, which `renderVerbs.ts` has already turned into a point.
  const numbers = verb.args.filter(isNumberArg).map((arg) => arg.value);
  if (verb.verb === "orbit") return orbitWriter(numbers, orbitPivot(resolved));
  return writerFor(verb.verb, numbers);
}

/** The verbs this slice animates. The clock skips anything absent, and `no_target` reports the rest. */
export const SHIPPED_VERBS: readonly string[] = [...WRITERS.keys(), "move", "orbit"];

export function writerFor(name: string, args: readonly number[]): VerbWriter | null {
  return WRITERS.get(name) ?? argumentWriter(name, args);
}
