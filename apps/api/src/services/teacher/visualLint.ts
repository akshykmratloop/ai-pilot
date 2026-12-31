import { MAX_VISUAL_HTML_CHARS } from "@aipilot/protocol";

interface Rule {
  pattern: RegExp;
  problem: string;
}

// Defense in depth only: the iframe sandbox + CSP are the real security boundary.
const RULES: Rule[] = [
  {
    pattern: /<script[^>]*\ssrc\s*=/i,
    problem: "external <script src> is not allowed; libraries are provided",
  },
  {
    pattern: /<(link|iframe|object|embed|meta|base|form|frame)\b/i,
    problem: "forbidden element (link/iframe/object/embed/meta/base/form)",
  },
  { pattern: /<\/?(html|head|body)\b/i, problem: "do not include html/head/body wrappers" },
  {
    pattern: /@import|url\(\s*['"]?\s*(https?:|\/\/|data:text\/html)/i,
    problem: "external resources are not allowed",
  },
  {
    pattern: /\b(src|href|xlink:href)\s*=\s*['"]\s*(https?:|\/\/)/i,
    problem: "external URLs are not allowed",
  },
  {
    pattern: /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/,
    problem: "network APIs are not allowed",
  },
  {
    pattern: /\b(eval\s*\(|new\s+Function\b|import\s*\()/,
    problem: "dynamic code execution is not allowed",
  },
  {
    pattern: /\b(document\.cookie|localStorage|sessionStorage|indexedDB)\b/,
    problem: "storage and cookies are not allowed",
  },
  {
    pattern:
      /\b(window|self|globalThis)\s*\.\s*(parent|top|opener)\b|\bparent\s*\.\s*(document|postMessage|location)/,
    problem: "access to the parent window is not allowed",
  },
  // Matches real navigation only. A bare `location` is a legitimate variable name in a
  // drawing (`node.location.x`), and the old `\blocation\s*(\.|=)` rule cost a full
  // regeneration every time a picture used one.
  {
    pattern:
      /\bpostMessage\b|\bwindow\s*\.\s*open\b|\b(?:window|document|self|top|parent)\s*\.\s*location\b|(?<![.\w$])location\s*\.\s*(?:href|assign|replace|reload|protocol|host|hostname|pathname|search|hash)\b|(?<![.\w$])location\s*=\s*['"`]/,
    problem: "messaging, popups and navigation are not allowed",
  },
];

export function extractHtml(raw: string): string {
  const fenced = /```(?:html)?\s*\n([\s\S]*?)```/i.exec(raw);
  return (fenced?.[1] ?? raw).trim();
}

export function lintVisual(html: string): string[] {
  if (html.length === 0) return ["output was empty"];
  if (html.length > MAX_VISUAL_HTML_CHARS) return ["output is too large; simplify the picture"];
  return RULES.filter((rule) => rule.pattern.test(html)).map((rule) => rule.problem);
}
