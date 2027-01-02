/**
 * The only way this directory touches the DOM, and deliberately a narrow one.
 *
 * §3.1: "text always via `textContent`". Nothing here takes markup: there is no `innerHTML`, no
 * `insertAdjacentHTML`, and no function that builds an element from a string. `domSafety.test.ts`
 * greps the renderer sources to keep that true as the directory grows.
 *
 * It matters even though labels are already sanitized. `cleanText` deliberately does NOT strip HTML
 * (`.claude/rules/validation.md` explains why no tag regex can both keep `x<y और y>z` and remove
 * `<x onmouseover=…>`), so a literal `<script>` CAN arrive inside a label as inert text.
 * `textContent` is what keeps it inert.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Every attribute R2 is allowed to write.
 *
 * A whitelist rather than a blacklist, because the danger is not a known-bad name but an unknown
 * one: with a blacklist, the next renderer to need an attribute gets it, and `href`, `xlink:href`,
 * `style` and every `on*` handler are one typo away. With this, they are unreachable from this
 * directory — which is what makes "there is no path from model text to an arbitrary attribute value"
 * structurally true instead of true by inspection.
 *
 * Notable absences, each deliberate:
 * - `id` — a scene id is model-chosen and an `id` attribute would collide with the host page.
 *   Elements are tracked in a `Map` the renderer owns instead.
 * - `marker-end` — an SVG marker also needs `id`, `refX` and `orient`, so it is unreachable anyway;
 *   arrowheads are drawn as a `polygon` in scene units, which scales with the viewBox.
 * - `style` — `setVar` is the one sanctioned route to a custom property; see below.
 */
const ALLOWED = new Set([
  "class",
  "cx",
  "cy",
  "d",
  "dominant-baseline",
  "fill",
  "font-family",
  "font-size",
  "height",
  "opacity",
  "points",
  "r",
  "rx",
  "ry",
  "stroke",
  "stroke-dasharray",
  // `draw`, every preset's default enter verb, reveals a stroke by animating the offset against the
  // dash array. It takes a number and nothing else, which is the same property that makes `setVar`
  // safe and `style` not: there is no string-concatenation surface to smuggle a second declaration
  // through. Without it `setAttr` THROWS inside a rAF callback, outside `handle()`'s try/catch, so
  // the board goes blank for a scene that parsed perfectly — exactly what G5 forbids.
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-width",
  "text-anchor",
  "transform",
  "viewBox",
  "width",
  "x",
  "x1",
  "x2",
  "y",
  "y1",
  "y2",
]);

/** Our own bug, never model input — so it is thrown, not reported as a scene repair. */
export class AttributeNotAllowedError extends Error {
  constructor(readonly attribute: string) {
    super(`board-engine may not write the attribute "${attribute}"`);
    this.name = "AttributeNotAllowedError";
  }
}

export function createSvg<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
): SVGElementTagNameMap[K] {
  return doc.createElementNS(SVG_NS, tag);
}

/** The single text path. Takes a string and sets it as text; it cannot take markup. */
export function setText(element: Element, value: string): void {
  element.textContent = value;
}

/**
 * Writes one whitelisted attribute.
 *
 * An unlisted name **throws** rather than returning quietly: a renderer asking for an attribute it
 * is not allowed to write is a bug in our code, and a silent no-op would ship a shape with no
 * geometry — which looks like a blank board and reports nothing, the K3 failure mode.
 */
export function setAttr(element: Element, name: string, value: string | number): void {
  if (!ALLOWED.has(name)) throw new AttributeNotAllowedError(name);
  element.setAttribute(name, String(value));
}

/**
 * Raises a node to the top of its own layer — §3.1's `hi`/`glow` lift.
 *
 * SVG has no `z-index`: document order IS paint order, so "in front" means "later among its
 * siblings". Re-appending to the same parent moves rather than copies, and the given order is
 * preserved, so a labelled shape keeps its label on top of its own mark.
 *
 * Scoped to the element's existing parent on purpose. §3.1 says "the top of its LAYER", and
 * `render.ts` keeps layouts in a layer below free objects precisely so a lift cannot promote a
 * layout node above the shapes drawn over it.
 */
export function lift(elements: readonly Element[]): void {
  for (const element of elements) element.parentNode?.appendChild(element);
}

/**
 * Sets a CSS custom property — the one sanctioned route, and why `style` stays off the whitelist.
 *
 * `style.setProperty` takes the property and the value as separate arguments, so it cannot express a
 * second declaration, a selector or an event handler however the value is shaped. A
 * `setAttr(el, "style", …)` would have exactly that string-concatenation surface, which is the
 * difference between the two.
 *
 * Values carry their own unit. A bare number substituted through `var()` into `font-size` is invalid
 * CSS — `font-size` takes a `<length-percentage>` — so it would be dropped and the label would
 * inherit the document's 16 px. Inside a `viewBox` one CSS pixel IS one user unit, so the renderer
 * passes `"2px"` and means two scene units.
 */
export function setVar(element: SVGElement | HTMLElement, name: string, value: string): void {
  if (!name.startsWith("--")) throw new AttributeNotAllowedError(name);
  element.style.setProperty(name, value);
}

/** Scene units as a CSS length. See `setVar` for why the suffix is not optional. */
export function units(value: number): string {
  return `${value}px`;
}

/**
 * The one write this module makes OUTSIDE the picture: the document root's language.
 *
 * It lives here because `domSafety.test.ts` holds the rule that every attribute write goes through
 * this file — that is what makes the whitelist worth having — and the document root is part of the
 * DOM. The alternative was exempting the frame client from the guard, which would have traded a
 * real invariant for one line's convenience.
 *
 * It is not `setAttr`: `lang` and `dir` are deliberately absent from `ALLOWED`, because nothing the
 * RENDERER draws should carry them. A persistent frame still has to relabel its document when the
 * scene's language changes (requirement C3 — a Devanagari label inside a frame marked `en` loses
 * its font stack and its shaping silently), so that write is named, narrow and validated rather
 * than hidden behind the general attribute setter.
 *
 * `dir` is a two-value enum at the type level; `lang` is shape-checked by the caller before it
 * arrives, because the registry that knows the real tags lives in the parent.
 */
export function setDocumentLanguage(doc: Document, lang: string, dir: "ltr" | "rtl"): void {
  doc.documentElement.setAttribute("lang", lang);
  doc.documentElement.setAttribute("dir", dir);
}
