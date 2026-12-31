import type { VisualKind } from "@aipilot/protocol";
import { RUNTIME_SCRIPT } from "./runtimeScript";
import { sanitizeFragment } from "./sanitizeFragment";

export interface SandboxDocumentOptions {
  /** Untrusted LLM fragment; sanitized here before it is embedded. */
  html: string;
  kind: VisualKind;
  /** Absolute URL of the vendored three.js IIFE; only embedded (and CSP-allowed) for kind "three". */
  threeUrl: string;
}

export class InvalidThreeUrlError extends Error {
  constructor(url: string) {
    super(`threeUrl must be an absolute http(s) URL without CSP-breaking characters: ${url}`);
    this.name = "InvalidThreeUrlError";
  }
}

/** Chalkboard palette shared with the visual prompt; kept in :root so fragments can use the vars. */
export const BASE_STYLE = [
  ":root{--board-bg:#1c2b27;--chalk:#f4f1e8;--chalk-dim:#b9c4bf;--accent-1:#f6c945;",
  "--accent-2:#7cc4f5;--accent-3:#8fd18b;--accent-4:#f28b82}",
  "html,body{margin:0;height:100%;overflow:hidden;background:var(--board-bg);",
  "color:var(--chalk);font-family:system-ui,sans-serif}",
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
  const { html, kind, threeUrl } = options;
  const isThree = kind === "three";
  if (isThree) assertThreeUrl(threeUrl);

  const csp = escapeAttribute(buildCsp(kind, threeUrl));
  const threeTag = isThree ? `<script src="${escapeAttribute(threeUrl)}"></script>` : "";
  const fragment = sanitizeFragment(html);

  return (
    "<!doctype html><html><head>" +
    `<meta http-equiv="Content-Security-Policy" content="${csp}">` +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<style>${BASE_STYLE}</style>` +
    threeTag +
    `<script>${RUNTIME_SCRIPT}</script>` +
    `</head><body>${fragment}</body></html>`
  );
}
