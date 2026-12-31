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
