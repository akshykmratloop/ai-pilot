import { describe, expect, it } from "vitest";
import { RUNTIME_AUDIT_SCRIPT } from "./runtimeAudit";
import { RUNTIME_SCRIPT } from "./runtimeScript";
import {
  BASE_STYLE,
  InvalidThreeUrlError,
  buildCsp,
  buildSandboxDocument,
} from "./sandboxDocument";

const THREE_URL = "https://app.test/vendor/three.iife.js";
const FRAGMENT = '<svg viewBox="0 0 10 10"><circle r="4"/></svg><script>draw();</script>';

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

function cspOf(doc: Document): string {
  const meta = doc.head.firstChild as HTMLMetaElement | null;
  return meta?.getAttribute("content") ?? "";
}

/**
 * Which of the three inline scripts this is.
 *
 * By identity against the exports, not by sniffing for a substring: the runtime CALLS
 * `__bbAudit` and the audit DEFINES it, so any substring test that looks for the name matches
 * both and silently mislabels the last script.
 */
function scriptKind(el: Element): string {
  if (el.hasAttribute("src")) return "three";
  const body = el.textContent ?? "";
  if (body === RUNTIME_SCRIPT) return "runtime";
  if (body === RUNTIME_AUDIT_SCRIPT) return "audit";
  return body.includes("__bbFloorPx=") ? "floor" : "unknown";
}

describe("buildSandboxDocument", () => {
  it("starts with a doctype and puts the CSP meta as the very first child of <head>", () => {
    const html = buildSandboxDocument({ html: FRAGMENT, kind: "svg", threeUrl: THREE_URL });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    const doc = parse(html);
    const first = doc.head.firstChild as Element;
    expect(first.nodeType).toBe(Node.ELEMENT_NODE);
    expect(first.tagName).toBe("META");
    expect(first.getAttribute("http-equiv")).toBe("Content-Security-Policy");
  });

  it("locks the CSP down: nothing may load or connect", () => {
    const csp = cspOf(
      parse(buildSandboxDocument({ html: FRAGMENT, kind: "svg", threeUrl: THREE_URL })),
    );
    for (const directive of [
      "default-src 'none'",
      "connect-src 'none'",
      "style-src 'unsafe-inline'",
      "img-src data: blob:",
      "font-src 'none'",
      "media-src 'none'",
      "frame-src 'none'",
      "worker-src 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ]) {
      expect(csp).toContain(directive);
    }
  });

  it.each(["svg", "canvas"] as const)("kind %s has no script URL and no three tag", (kind) => {
    const doc = parse(buildSandboxDocument({ html: FRAGMENT, kind, threeUrl: THREE_URL }));
    const csp = cspOf(doc);
    expect(csp).toContain("script-src 'unsafe-inline';");
    expect(csp).not.toMatch(/https?:/);
    expect(doc.head.querySelectorAll("script[src]")).toHaveLength(0);
  });

  it("kind three embeds the exact vendor URL in both the script tag and the CSP", () => {
    const doc = parse(buildSandboxDocument({ html: FRAGMENT, kind: "three", threeUrl: THREE_URL }));
    expect(cspOf(doc)).toContain(`script-src 'unsafe-inline' ${THREE_URL};`);
    const external = doc.head.querySelectorAll("script[src]");
    expect(external).toHaveLength(1);
    expect(external[0]?.getAttribute("src")).toBe(THREE_URL);
  });

  /**
   * The order is load-bearing twice over: the CSP must govern everything after it, and the
   * runtime must come LAST of the three inline scripts, because it is what calls the measuring
   * half and reads the floor — both of which have to exist by then.
   */
  it("orders head children: csp, charset, viewport, style, [three], floor, audit, runtime", () => {
    const doc = parse(buildSandboxDocument({ html: FRAGMENT, kind: "three", threeUrl: THREE_URL }));
    const children = Array.from(doc.head.children);
    const label = (el: Element) => (el.tagName === "SCRIPT" ? scriptKind(el) : el.tagName);
    expect(children.map(label)).toEqual([
      "META",
      "META",
      "META",
      "STYLE",
      "three",
      "floor",
      "audit",
      "runtime",
    ]);
    expect(children[1]?.getAttribute("charset")).toBe("utf-8");
    expect(children[2]?.getAttribute("name")).toBe("viewport");
    expect(children[7]?.textContent).toBe(RUNTIME_SCRIPT);
  });

  /** The floor reaches the frame as a number, so nothing a caller passes can arrive as code. */
  it("injects the font floor as a bare number, and zero when none is given", () => {
    const withFloor = buildSandboxDocument({
      html: FRAGMENT,
      kind: "svg",
      threeUrl: THREE_URL,
      fontFloorPx: 16,
    });
    expect(withFloor).toContain("window.__bbFloorPx=16;");
    const without = buildSandboxDocument({ html: FRAGMENT, kind: "svg", threeUrl: THREE_URL });
    expect(without).toContain("window.__bbFloorPx=0;");
  });

  it("defines every palette variable and the non-scrolling frame in the base style", () => {
    const doc = parse(
      buildSandboxDocument({ html: FRAGMENT, kind: "canvas", threeUrl: THREE_URL }),
    );
    const style = doc.head.querySelector("style")?.textContent ?? "";
    expect(style).toBe(BASE_STYLE);
    /**
     * Names only, deliberately: asserting the VALUES here would be tautological now that
     * `BASE_STYLE` is built from `@/design/tokens`. The value coverage — which is what was missing
     * when six of these seven drifted away from `globals.css` — lives in
     * `design/tokens.drift.test.ts`, against the built document.
     */
    for (const name of [
      "--board-bg",
      "--board-frame",
      "--chalk",
      "--chalk-dim",
      "--accent-1",
      "--accent-2",
      "--accent-3",
      "--accent-4",
      "--board-font",
    ]) {
      expect(style).toContain(`${name}:`);
    }
    expect(style).toContain("overflow:hidden");
    expect(style).toContain("animation-play-state:paused!important");
  });

  it("places the sanitized fragment in <body> after the runtime script", () => {
    const attack = `${FRAGMENT}<iframe src="https://evil.test"></iframe>`;
    const html = buildSandboxDocument({ html: attack, kind: "svg", threeUrl: THREE_URL });
    const doc = parse(html);
    expect(doc.body.querySelector("svg circle")).not.toBeNull();
    expect(doc.body.querySelector("iframe")).toBeNull();
    expect(doc.body.querySelectorAll("script")).toHaveLength(1);
    expect(html.indexOf(RUNTIME_SCRIPT)).toBeLessThan(html.indexOf("<body>"));
  });

  it("renders an empty body for oversized fragments instead of throwing", () => {
    const huge = "<svg></svg>".repeat(20_000);
    const doc = parse(buildSandboxDocument({ html: huge, kind: "svg", threeUrl: THREE_URL }));
    expect(doc.body.children).toHaveLength(0);
  });

  it("rejects a non-absolute or CSP-breaking three URL only for kind three", () => {
    for (const bad of [
      "/vendor/three.iife.js",
      "https://x.test/a;script-src *",
      "javascript:alert(1)",
      "",
    ]) {
      expect(() => buildSandboxDocument({ html: FRAGMENT, kind: "three", threeUrl: bad })).toThrow(
        InvalidThreeUrlError,
      );
      expect(() =>
        buildSandboxDocument({ html: FRAGMENT, kind: "svg", threeUrl: bad }),
      ).not.toThrow();
    }
  });

  it("escapes the URL inside attributes", () => {
    const url = "https://app.test/vendor/three.iife.js?v=1&x=2";
    const html = buildSandboxDocument({ html: FRAGMENT, kind: "three", threeUrl: url });
    expect(html).toContain('src="https://app.test/vendor/three.iife.js?v=1&amp;x=2"');
    expect(buildCsp("three", url)).toContain(url);
  });
});

describe("RUNTIME_SCRIPT", () => {
  it("is small, parseable ES2020 and cannot break out of its <script> element", () => {
    expect(RUNTIME_SCRIPT.split("\n").length).toBeLessThan(120);
    expect(() => new Function(RUNTIME_SCRIPT)).not.toThrow();
    expect(RUNTIME_SCRIPT.toLowerCase()).not.toContain("</script");
    expect(RUNTIME_SCRIPT).not.toContain("<!--");
  });

  it("never touches the network, storage or the parent document", () => {
    for (const forbidden of [
      "fetch(",
      "XMLHttpRequest",
      "WebSocket",
      "sendBeacon",
      "localStorage",
      "document.cookie",
      "parent.document",
    ]) {
      expect(RUNTIME_SCRIPT).not.toContain(forbidden);
    }
  });
});
