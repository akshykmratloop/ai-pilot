import { MAX_VISUAL_HTML_CHARS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { sanitizeFragment } from "./sanitizeFragment";

/** Reference serialization: what the browser would produce for an already-clean fragment. */
function roundTrip(html: string): string {
  const doc = new DOMParser().parseFromString(
    `<!doctype html><html><body>${html}</body></html>`,
    "text/html",
  );
  return doc.body.innerHTML;
}

const CLEAN_FRAGMENT = [
  "<style>.dot{fill:var(--accent-1)}@keyframes spin{to{transform:rotate(360deg)}}</style>",
  '<svg viewBox="0 0 100 60" role="img" aria-label="Sun">',
  '<circle class="dot" cx="50" cy="30" r="10"><animate attributeName="r" values="10;12;10" dur="2s" repeatCount="indefinite"/></circle>',
  '<text x="50" y="55" fill="var(--chalk)" font-size="6">Sun</text>',
  '<use href="#dot"/>',
  "</svg>",
  '<canvas id="c"></canvas>',
  "<script>const c = document.getElementById('c'); if (c) { c.width = 10; }</script>",
].join("");

describe("sanitizeFragment keeps legitimate pictures intact", () => {
  it("preserves a clean svg/canvas/style/script fragment semantically byte-for-byte", () => {
    expect(sanitizeFragment(CLEAN_FRAGMENT)).toBe(roundTrip(CLEAN_FRAGMENT));
  });

  it("is idempotent", () => {
    const once = sanitizeFragment(CLEAN_FRAGMENT);
    expect(sanitizeFragment(once)).toBe(once);
  });

  it("keeps same-document and inline-image references", () => {
    const out = sanitizeFragment(
      '<svg><use href="#shape"/><use xlink:href="#other"/><image href="data:image/png;base64,AAAA"/></svg>',
    );
    expect(out).toContain('href="#shape"');
    expect(out).toContain('xlink:href="#other"');
    expect(out).toContain('href="data:image/png;base64,AAAA"');
  });

  it("allows inline event handlers (CSP allows inline; the sandbox is the boundary)", () => {
    expect(sanitizeFragment('<svg onload="init()"></svg>')).toContain('onload="init()"');
  });

  it("drops html/head/body wrappers but keeps their content", () => {
    const out = sanitizeFragment(
      "<html><head><style>p{}</style></head><body><svg></svg></body></html>",
    );
    expect(out).toBe("<style>p{}</style><svg></svg>");
  });

  it("returns an empty string for empty or oversized input", () => {
    expect(sanitizeFragment("")).toBe("");
    expect(sanitizeFragment("<svg></svg>".repeat(MAX_VISUAL_HTML_CHARS / 11 + 1))).toBe("");
    expect(sanitizeFragment("x".repeat(MAX_VISUAL_HTML_CHARS))).toBe(
      "x".repeat(MAX_VISUAL_HTML_CHARS),
    );
  });
});

describe("sanitizeFragment removes framing, navigation and loading vectors", () => {
  it.each([
    ["iframe", '<iframe src="https://evil.test"></iframe>', "<iframe"],
    ["iframe srcdoc", '<iframe srcdoc="<script>x()</script>"></iframe>', "<iframe"],
    ["meta refresh", '<meta http-equiv="refresh" content="0;url=https://evil.test">', "<meta"],
    ["base", '<base href="https://evil.test/">', "<base"],
    ["link", '<link rel="stylesheet" href="https://evil.test/x.css">', "<link"],
    [
      "form",
      '<form action="https://evil.test"><input name="a"><button>go</button></form>',
      "<form",
    ],
    ["object", '<object data="https://evil.test/x.swf"></object>', "<object"],
    ["embed", '<embed src="https://evil.test/x.svg">', "<embed"],
    ["template", "<template><iframe></iframe></template>", "<template"],
    ["noscript", "<noscript><iframe></iframe></noscript>", "<noscript"],
    ["portal", '<portal src="https://evil.test"></portal>', "<portal"],
  ])("strips %s", (_name, payload, marker) => {
    const out = sanitizeFragment(`<svg></svg>${payload}<p>after</p>`);
    expect(out.toLowerCase()).not.toContain(marker);
    expect(out).toContain("<p>after</p>");
    expect(out).toContain("<svg></svg>");
  });

  it("removes every form control, not just the form element", () => {
    const out = sanitizeFragment(
      '<input type="image" src="https://evil.test"><textarea></textarea><select><option>x</option></select>',
    );
    expect(out).toBe("");
  });

  it("removes external <script src> and keeps the first inline script only", () => {
    const out = sanitizeFragment(
      '<script src="https://evil.test/x.js"></script><script>first()</script><script>second()</script>',
    );
    expect(out).toBe("<script>first()</script>");
  });

  it("skips non-JavaScript script types when choosing the kept script", () => {
    const out = sanitizeFragment(
      '<script type="speculationrules">{}</script><script type="text/javascript" nonce="x">ok()</script>',
    );
    expect(out).toBe("<script>ok()</script>");
  });

  it("keeps type=module but strips every other script attribute", () => {
    expect(
      sanitizeFragment('<script type="module" crossorigin="anonymous" async>m()</script>'),
    ).toBe('<script type="module">m()</script>');
  });

  it("removes a script that references an external source through href", () => {
    expect(sanitizeFragment('<svg><script href="https://evil.test/x.js"></script></svg>')).toBe(
      "<svg></svg>",
    );
  });

  it("neutralizes <a> navigation and javascript: URLs", () => {
    const out = sanitizeFragment(
      '<a href="https://evil.test" target="_blank" rel="noopener" download>link</a>' +
        '<a href="javascript:alert(1)">js</a><a href="#local">local</a>',
    );
    expect(out).toBe("<a>link</a><a>js</a><a>local</a>");
  });

  it("neutralizes SVG <a> and <area> navigation too", () => {
    const out = sanitizeFragment(
      '<svg><a xlink:href="https://evil.test" href="#x"><text>t</text></a></svg><area href="/x">',
    );
    expect(out).toBe("<svg><a><text>t</text></a></svg><area>");
  });

  it("strips external <use>/<image> references but keeps the element", () => {
    const out = sanitizeFragment(
      '<svg><use href="https://evil.test/s.svg#a"/><use xlink:href="//evil.test/s.svg#b"/><image href="https://evil.test/i.png" width="4"/></svg>',
    );
    expect(out).toBe('<svg><use></use><use></use><image width="4"></image></svg>');
  });

  it("strips javascript: values regardless of attribute, case or embedded control characters", () => {
    const out = sanitizeFragment(
      '<div data-url=" JaVaScRiPt:alert(1)" title="ok"></div><svg><image href="jav&#x09;ascript:alert(1)"/></svg>',
    );
    expect(out).toBe('<div title="ok"></div><svg><image></image></svg>');
  });

  it("strips srcdoc and external src attributes while keeping inline images", () => {
    const out = sanitizeFragment(
      '<div srcdoc="x"></div><img src="https://evil.test/x.png"><img src="data:image/gif;base64,R0lGOD">',
    );
    expect(out).toBe('<div></div><img><img src="data:image/gif;base64,R0lGOD">');
  });

  it("drops iframes embedded through <foreignObject> but keeps the rest of it", () => {
    const out = sanitizeFragment(
      '<svg><foreignObject><iframe src="https://evil.test"></iframe><p>ok</p></foreignObject></svg>',
    );
    expect(out).toBe("<svg><foreignObject><p>ok</p></foreignObject></svg>");
  });

  it("removes SMIL animations that retarget href/src/event attributes", () => {
    const out = sanitizeFragment(
      '<svg><a><set attributeName="href" to="https://evil.test"/><animate attributeName="onclick" to="x()"/><animate attributeName="r" to="3"/></a></svg>',
    );
    expect(out).toBe('<svg><a><animate attributeName="r" to="3"></animate></a></svg>');
  });

  it("handles a </script> breakout inside a string the way the browser would", () => {
    const out = sanitizeFragment(
      '<script>var s = "</script><iframe src="https://evil.test"></iframe>";</script>',
    );
    expect(out.toLowerCase()).not.toContain("<iframe");
    expect(out).toContain('<script>var s = "</script>');
  });
});
