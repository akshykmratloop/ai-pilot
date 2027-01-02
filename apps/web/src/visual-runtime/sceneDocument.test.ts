import { LANGUAGES } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { RUNTIME_AUDIT_SCRIPT } from "./runtimeAudit";
import { RUNTIME_SCRIPT } from "./runtimeScript";
import { InvalidSandboxOriginError } from "./sandboxDocument";
import { buildSceneDocument } from "./sceneDocument";
import { BOARD_VENDOR_PATH } from "./vendorPaths.mjs";

const ORIGIN = "https://app.test";

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

function cspOf(doc: Document): string {
  const meta = doc.head.firstChild as HTMLMetaElement | null;
  return meta?.getAttribute("content") ?? "";
}

describe("the persistent frame's document", () => {
  it("ships no picture: the body is empty", () => {
    // The property the whole slice rests on. A document with a baked fragment is a document that
    // must be replaced for the next picture, which is the reboot-per-step this slice removes.
    const doc = parse(buildSceneDocument({ origin: ORIGIN }));
    expect(doc.body.childNodes).toHaveLength(0);
    expect(doc.body.innerHTML).toBe("");
  });

  it("puts the CSP first, so it governs the scripts that follow", () => {
    const doc = parse(buildSceneDocument({ origin: ORIGIN }));
    const first = doc.head.firstChild as HTMLMetaElement;
    expect(first.getAttribute("http-equiv")).toBe("Content-Security-Policy");
    expect(cspOf(doc)).toContain("default-src 'none'");
  });

  it("is byte-identical across presets and languages, except for the lang attributes", () => {
    // Criterion 3, asserted on the built document rather than on the constant compared with
    // itself: the CSP is what must not vary, while `lang` must.
    const english = buildSceneDocument({ origin: ORIGIN, lang: "en" });
    const hindi = buildSceneDocument({ origin: ORIGIN, lang: "hi" });
    expect(cspOf(parse(hindi))).toBe(cspOf(parse(english)));
    // Against the registry, not a literal: `htmlLang` is regional on purpose
    // (`language.ts:26-31`), so a test that hardcoded "hi" would pin the wrong value — and a
    // child writing the bare code over it is the defect this assertion found.
    expect(parse(english).documentElement.getAttribute("lang")).toBe(LANGUAGES.en.htmlLang);
    expect(parse(hindi).documentElement.getAttribute("lang")).toBe(LANGUAGES.hi.htmlLang);
    // And nothing else differs: the documents are equal once the html tag is dropped.
    const withoutHtmlTag = (html: string): string =>
      html.replace(/^<!doctype html><html[^>]*>/, "");
    expect(withoutHtmlTag(hindi)).toBe(withoutHtmlTag(english));
  });

  it("loads the engine from the shared vendor path, absolute", () => {
    const doc = parse(buildSceneDocument({ origin: ORIGIN }));
    const src = doc.querySelector("script[src]")?.getAttribute("src");
    expect(src).toBe(`${ORIGIN}${BOARD_VENDOR_PATH}`);
    // And that URL is one the policy actually allows, which is the pairing a rename breaks.
    expect(cspOf(doc)).toContain(src ?? "NOPE");
  });

  it("carries the audit reporter and NOT the HTML path's runtime script", () => {
    // D9, and the reason is in the code: `runtimeScript.ts` auto-runs the audit on a timer after
    // load, which in a frame whose body is empty at boot reports a blank board before any scene
    // exists — and it would own `ready`/`pause`/`resume`, which here belong to the engine client.
    const html = buildSceneDocument({ origin: ORIGIN });
    expect(html).toContain(RUNTIME_AUDIT_SCRIPT);
    expect(html).not.toContain(RUNTIME_SCRIPT);
  });

  it("does not set the in-frame font floor, so the clamp cannot mutate engine text", () => {
    // `runtimeAudit.ts:98` bails when the floor is falsy, and slice 2 already puts the floor on
    // every label it draws. A second enforcer here would rewrite attributes the render test pins.
    expect(buildSceneDocument({ origin: ORIGIN })).not.toContain("__bbFloorPx");
  });

  it("hands the engine its window by an explicit call, after the bundle tag", () => {
    const html = buildSceneDocument({ origin: ORIGIN });
    const bundleAt = html.indexOf(BOARD_VENDOR_PATH);
    const connectAt = html.indexOf("AriaBoard.connect");
    expect(bundleAt).toBeGreaterThan(-1);
    expect(connectAt).toBeGreaterThan(bundleAt);
  });

  it("refuses an origin that could inject a directive", () => {
    expect(() => buildSceneDocument({ origin: "https://app.test;script-src *" })).toThrow(
      InvalidSandboxOriginError,
    );
  });

  it("escapes the origin where it reaches an attribute", () => {
    // Defence in depth: the origin is validated above, so this asserts the second gate rather than
    // the first. A policy built from an unescaped value is how a quote ends an attribute early.
    const html = buildSceneDocument({ origin: "https://app.test/a&b" });
    expect(html).toContain("a&amp;b");
    // Scoped to the head's attributes. The same origin also reaches `connect()` as a JSON string
    // literal inside a `<script>`, where `&` is ordinary text and escaping it would hand the frame
    // a different origin than the one it was embedded from — so the exclusion cannot be global.
    const head = html.slice(0, html.indexOf("<script>window.AriaBoard"));
    expect(head).not.toContain("a&b");
  });

  it("tells the frame which origin embedded it, as a script-safe literal", () => {
    /*
     * The value the frame checks `event.origin` against. It is JSON-encoded rather than
     * attribute-escaped because it lands inside a script: an HTML-escaped quote would be literal
     * text there, while a raw one would close the string. `CSP_SAFE_URL` has already refused `<`,
     * `>`, quotes and backslashes by this point, so this is the second gate, not the only one.
     */
    expect(buildSceneDocument({ origin: "https://app.test" })).toContain(
      'connect(window,"https://app.test")',
    );
  });
});
