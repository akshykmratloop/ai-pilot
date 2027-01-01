import { LANGUAGES, langAttributes, type LangCode, type VisualKind } from "@aipilot/protocol";
import { BOARD_FONT_STACK, BOARD_TOKENS } from "@/design/tokens";
import { RUNTIME_AUDIT_SCRIPT } from "./runtimeAudit";
import { RUNTIME_SCRIPT } from "./runtimeScript";
import { sanitizeFragment } from "./sanitizeFragment";

export interface SandboxDocumentOptions {
  /** Untrusted LLM fragment; sanitized here before it is embedded. */
  html: string;
  kind: VisualKind;
  /** Absolute URL of the vendored three.js IIFE; only embedded (and CSP-allowed) for kind "three". */
  threeUrl: string;
  /**
   * The board`s own language, for `<html lang>` inside the frame.
   *
   * A srcdoc document has an opaque origin and inherits nothing from the parent, so the frame
   * would otherwise be `lang`-less while carrying Devanagari labels — which is what decides
   * font fallback and how a screen reader pronounces them.
   */
  lang?: LangCode;
  /**
   * The smallest readable text, in CSS px, for the audit's in-frame clamp.
   *
   * Passed in rather than derived here, because it depends on the student's level as well as
   * the language, and the frame knows neither. 0 leaves the clamp inert, which is what a caller
   * that does not care about the audit gets.
   */
  fontFloorPx?: number;
}

export class InvalidThreeUrlError extends Error {
  constructor(url: string) {
    super(`threeUrl must be an absolute http(s) URL without CSP-breaking characters: ${url}`);
    this.name = "InvalidThreeUrlError";
  }
}

/**
 * The board palette, in `:root` so LLM fragments can use the variables by name.
 *
 * Generated from `@/design/tokens`, NOT copied. These seven values used to be a second hardcoded
 * copy of `globals.css`, and six of them had drifted apart, so a picture was drawn in different
 * chalk colours than the UI framing it. `design/tokens.drift.test.ts` asserts the built document
 * still carries every token value.
 *
 * `--board-font` names the platform Devanagari faces explicitly instead of leaving per-glyph
 * fallback to luck (requirement C3). There is no webfont: a srcdoc frame has an opaque origin and
 * cannot see `next/font` faces, and the CSP is `font-src 'none'`. The chalk handwriting face is
 * booked to 1.8a — see the TASKS.md deferral row for the measured sizes and the mechanism.
 */
const PALETTE = Object.entries(BOARD_TOKENS)
  .map(([name, value]) => `${name}:${value}`)
  .join(";");

export const BASE_STYLE = [
  `:root{${PALETTE};--board-font:${BOARD_FONT_STACK}}`,
  "html,body{margin:0;height:100%;overflow:hidden;background:var(--board-bg);",
  "color:var(--chalk);font-family:var(--board-font)}",
  "svg:not(svg svg),canvas{display:block;width:100%;height:100%}",
  ".bb-paused,.bb-paused *{animation-play-state:paused!important}",
].join("");

const CSP_SAFE_URL = /^https?:\/\/[^\s;,'"<>`\\]+$/i;

function assertThreeUrl(url: string): void {
  if (!CSP_SAFE_URL.test(url)) throw new InvalidThreeUrlError(url);
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Builds the CSP: nothing loads except inline script/style and, for "three", the exact vendor URL. */
export function buildCsp(kind: VisualKind, threeUrl: string): string {
  const scriptSrc = kind === "three" ? `'unsafe-inline' ${threeUrl}` : "'unsafe-inline'";
  return [
    "default-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "connect-src 'none'",
    "font-src 'none'",
    "media-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * Returns the complete `srcdoc` document. Head order is load-bearing: the CSP meta must be
 * the first child so it governs everything that follows, then charset/viewport, base style,
 * the (optional) three.js script, the runtime script, and finally the sanitized fragment.
 */
export function buildSandboxDocument(options: SandboxDocumentOptions): string {
  const { html, kind, threeUrl, lang = "en", fontFloorPx = 0 } = options;
  const isThree = kind === "three";
  if (isThree) assertThreeUrl(threeUrl);

  const csp = escapeAttribute(buildCsp(kind, threeUrl));
  const threeTag = isThree ? `<script src="${escapeAttribute(threeUrl)}"></script>` : "";
  const fragment = sanitizeFragment(html);
  const attributes = langAttributes(LANGUAGES[lang]);

  return (
    `<!doctype html><html lang="${escapeAttribute(attributes.lang)}" dir="${attributes.dir}"><head>` +
    `<meta http-equiv="Content-Security-Policy" content="${csp}">` +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<style>${BASE_STYLE}</style>` +
    threeTag +
    /* The floor first, then the measuring half, then the runtime that calls it. A number,
       never a string, so nothing the parent passes can reach the script as code. */
    `<script>window.__bbFloorPx=${Number(fontFloorPx) || 0};</script>` +
    `<script>${RUNTIME_AUDIT_SCRIPT}</script>` +
    `<script>${RUNTIME_SCRIPT}</script>` +
    `</head><body>${fragment}</body></html>`
  );
}
