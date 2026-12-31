import { describe, expect, it } from "vitest";
import { GOOD_SVG } from "../../test/fixtures";
import { extractHtml, lintVisual } from "./visualLint";

describe("extractHtml", () => {
  it("unwraps a fenced html block", () => {
    expect(extractHtml("Here:\n```html\n<svg/>\n```\nDone")).toBe("<svg/>");
  });

  it("returns bare html trimmed", () => {
    expect(extractHtml("  <svg/>  ")).toBe("<svg/>");
  });
});

describe("lintVisual", () => {
  it("accepts a clean svg and a clean canvas script", () => {
    expect(lintVisual(GOOD_SVG)).toEqual([]);
    expect(
      lintVisual("<canvas id=c></canvas><script>requestAnimationFrame(()=>{})</script>"),
    ).toEqual([]);
  });

  it("allows three.js scene-graph .parent usage", () => {
    expect(lintVisual("<script>mesh.parent.add(light); const top = 3;</script>")).toEqual([]);
  });

  // `location` is an ordinary word in a drawing. The old rule matched any of these and
  // cost a full regeneration, which is where ~7% of blank boards came from.
  it.each([
    ["property read", "<script>const x = node.location.x;</script>"],
    ["property write", "<script>leaf.location = { x: 1, y: 2 };</script>"],
    ["local variable", "<script>let location = 4; location = 5;</script>"],
    ["object key", "<script>const o = { location: 'leaf' };</script>"],
    ["label text", "<svg><text>Location of the leaf</text></svg>"],
  ])("accepts a picture that uses `location` as data (%s)", (_name, html) => {
    expect(lintVisual(html)).toEqual([]);
  });

  it.each([
    ["window.location", "<script>window.location = 'https://x'</script>"],
    ["location.href", "<script>location.href = 'https://x'</script>"],
    ["location.assign", "<script>location.assign('https://x')</script>"],
    ["location.reload", "<script>location.reload()</script>"],
    ["document.location", "<script>document.location.pathname</script>"],
    ["bare navigation", "<script>location = 'https://x'</script>"],
  ])("still rejects real navigation (%s)", (_name, html) => {
    expect(lintVisual(html).length).toBeGreaterThan(0);
  });

  it.each([
    ["external script", "<script src='https://evil.example/x.js'></script>"],
    ["iframe", "<iframe src='about:blank'></iframe>"],
    ["fetch", "<script>fetch('/steal')</script>"],
    ["xhr", "<script>new XMLHttpRequest()</script>"],
    ["websocket", "<script>new WebSocket('wss://x')</script>"],
    ["eval", "<script>eval('1')</script>"],
    ["Function ctor", "<script>new Function('return 1')()</script>"],
    ["dynamic import", "<script>import('https://x/y.js')</script>"],
    ["cookie", "<script>document.cookie</script>"],
    ["localStorage", "<script>localStorage.x=1</script>"],
    ["window.parent", "<script>window.parent.document.title='x'</script>"],
    ["window.top", "<script>window.top.location='x'</script>"],
    ["postMessage", "<script>postMessage('x','*')</script>"],
    ["css import", "<style>@import 'https://x/a.css';</style>"],
    ["css url", "<style>a{background:url(https://x/a.png)}</style>"],
    ["remote img", "<img src='https://x/a.png'>"],
    ["html wrapper", "<html><body></body></html>"],
    ["meta refresh", "<meta http-equiv='refresh' content='0;url=https://x'>"],
  ])("rejects %s", (_name, html) => {
    expect(lintVisual(html).length).toBeGreaterThan(0);
  });

  it("rejects empty and oversized output", () => {
    expect(lintVisual("")).toEqual(["output was empty"]);
    expect(lintVisual("x".repeat(120_001))[0]).toMatch(/too large/);
  });
});
