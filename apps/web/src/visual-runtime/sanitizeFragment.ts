import { MAX_VISUAL_HTML_CHARS } from "@aipilot/protocol";

/**
 * Parent-side defensive pass over the untrusted LLM fragment. The iframe sandbox + CSP are
 * the real security boundary; this removes navigation, framing, forms and external
 * resource vectors so a broken picture fails quietly instead of leaving the board.
 * Parsing happens in an inert DOMParser document, so nothing here ever executes.
 */

const REMOVED_ELEMENTS = new Set([
  "meta",
  "base",
  "link",
  "iframe",
  "frame",
  "frameset",
  "portal",
  "fencedframe",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "optgroup",
  "datalist",
  "template",
  "noscript",
]);
const NAVIGATION_ELEMENTS = new Set(["a", "area"]);
const NAVIGATION_ATTRIBUTES = new Set(["target", "download", "ping", "rel"]);
const SMIL_ELEMENTS = new Set(["animate", "set", "animatemotion", "animatetransform"]);
const REMOVED_URL_ATTRIBUTES = new Set([
  "action",
  "formaction",
  "data",
  "srcset",
  "ping",
  "poster",
  "background",
  "cite",
  "codebase",
  "longdesc",
  "manifest",
  "dynsrc",
  "lowsrc",
]);
const JS_SCRIPT_TYPES = new Set(["", "text/javascript", "application/javascript", "module"]);

// eslint-disable-next-line no-control-regex
const CONTROL_AND_SPACE = /[\x00-\x20\x7f-\x9f]/g;

function normalizeUrl(value: string): string {
  return value.replace(CONTROL_AND_SPACE, "").toLowerCase();
}

function isScriptUrl(value: string): boolean {
  const url = normalizeUrl(value);
  return url.startsWith("javascript:") || url.startsWith("vbscript:");
}

/** Same-document references and inline images only. */
function isSafeReference(value: string): boolean {
  const url = normalizeUrl(value);
  return url.startsWith("#") || url.startsWith("data:image/");
}

function isHref(attributeName: string): boolean {
  return attributeName === "href" || attributeName.endsWith(":href");
}

function shouldDropAttribute(element: Element, attribute: Attr): boolean {
  const name = attribute.name.toLowerCase();
  const value = attribute.value;
  if (name === "srcdoc" || REMOVED_URL_ATTRIBUTES.has(name)) return true;
  if (isScriptUrl(value)) return true;
  if (NAVIGATION_ELEMENTS.has(element.localName.toLowerCase())) {
    if (isHref(name) || NAVIGATION_ATTRIBUTES.has(name)) return true;
  }
  if (isHref(name) || name === "src") return !isSafeReference(value);
  return false;
}

function sanitizeAttributes(element: Element): void {
  for (const attribute of Array.from(element.attributes)) {
    if (shouldDropAttribute(element, attribute)) element.removeAttributeNode(attribute);
  }
}

/** SMIL may retarget `href`/`src`/event attributes at runtime; drop such animations outright. */
function isDangerousAnimation(element: Element): boolean {
  const target = (element.getAttribute("attributeName") ?? "").trim().toLowerCase();
  return isHref(target) || target === "src" || target === "srcdoc" || target.startsWith("on");
}

function isExternalScript(script: Element): boolean {
  return Array.from(script.attributes).some(
    (attribute) => attribute.name.toLowerCase() === "src" || isHref(attribute.name.toLowerCase()),
  );
}

function isInlineJavaScript(script: Element): boolean {
  const type = (script.getAttribute("type") ?? "").trim().toLowerCase();
  return !isExternalScript(script) && JS_SCRIPT_TYPES.has(type);
}

/** Keeps exactly the first inline JavaScript <script>, stripped to a bare (or module) tag. */
function keepFirstInlineScript(scripts: Element[]): void {
  let kept = false;
  for (const script of scripts) {
    if (kept || !isInlineJavaScript(script)) {
      script.remove();
      continue;
    }
    kept = true;
    const isModule = (script.getAttribute("type") ?? "").trim().toLowerCase() === "module";
    for (const attribute of Array.from(script.attributes)) script.removeAttributeNode(attribute);
    if (isModule) script.setAttribute("type", "module");
  }
}

function sanitizeElement(element: Element): void {
  const name = element.localName.toLowerCase();
  if (REMOVED_ELEMENTS.has(name) || (SMIL_ELEMENTS.has(name) && isDangerousAnimation(element))) {
    element.remove();
    return;
  }
  sanitizeAttributes(element);
}

/**
 * Returns the fragment re-serialized without framing, navigation, form and external
 * resource vectors. Oversized input (> MAX_VISUAL_HTML_CHARS) yields an empty string.
 */
export function sanitizeFragment(html: string): string {
  if (html.length === 0 || html.length > MAX_VISUAL_HTML_CHARS) return "";
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<!doctype html><html><head></head><body>${html}</body></html>`,
    "text/html",
  );
  const body = doc.body;
  const elements = Array.from(body.querySelectorAll("*"));
  const scripts: Element[] = [];

  for (const element of elements) {
    if (!element.isConnected) continue;
    if (element.localName.toLowerCase() === "script") scripts.push(element);
    else sanitizeElement(element);
  }
  keepFirstInlineScript(scripts.filter((script) => script.isConnected));
  return body.innerHTML;
}
