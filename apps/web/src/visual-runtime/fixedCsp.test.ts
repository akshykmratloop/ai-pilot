import { describe, expect, it } from "vitest";
import { InvalidSandboxOriginError, buildCsp, buildFixedCsp } from "./sandboxDocument";
import { VENDOR_SCRIPT_PATHS } from "./vendorPaths.mjs";

/**
 * The persistent frame's one policy (§3.2).
 *
 * Two properties carry this file. First, the policy may not VARY — it is fixed at document
 * creation, so anything that changes it means rebuilding the frame, which is the thing slice 3
 * exists to prevent. Second, it may not be LOOSER than the HTML path except where the plan says so,
 * because a permanently-open frame is a bigger prize than a per-visual one.
 */

const ORIGIN = "https://app.test";

function directives(csp: string): Map<string, string> {
  return new Map(
    csp.split("; ").map((part) => {
      const space = part.indexOf(" ");
      return space === -1 ? [part, ""] : [part.slice(0, space), part.slice(space + 1)];
    }),
  );
}

describe("the fixed CSP", () => {
  it("permits exactly the four vendored scripts, absolute and same-origin", () => {
    const scriptSrc = directives(buildFixedCsp(ORIGIN)).get("script-src") ?? "";
    const sources = scriptSrc.split(" ");
    expect(sources[0]).toBe("'unsafe-inline'");
    expect(sources.slice(1)).toEqual(VENDOR_SCRIPT_PATHS.map((path) => `${ORIGIN}${path}`));
  });

  it("is the same string for every caller, because it takes nothing that could vary", () => {
    // The guarantee is structural: `buildFixedCsp` has one parameter and it is the origin. A test
    // cannot enumerate presets and languages it was never given, so it asserts the shape instead —
    // `sceneDocument.test.ts` asserts the built document across two {preset, lang} pairs.
    expect(buildFixedCsp(ORIGIN)).toBe(buildFixedCsp(ORIGIN));
    expect(buildFixedCsp(`${ORIGIN}/`)).toBe(buildFixedCsp(ORIGIN));
    expect(buildFixedCsp(`${ORIGIN}///`)).toBe(buildFixedCsp(ORIGIN));
  });

  it("names every directive the HTML path names, so nothing is dropped by omission", () => {
    // A missing directive does not fail loudly — it falls back to `default-src 'none'` today and to
    // whatever a future edit makes it tomorrow. Comparing the NAME sets catches a dropped line that
    // comparing values would not.
    expect([...directives(buildFixedCsp(ORIGIN)).keys()]).toEqual([
      ...directives(buildCsp("svg", "https://app.test/vendor/three.iife.js")).keys(),
    ]);
  });

  it("differs from the HTML path only in script-src and font-src", () => {
    const fixed = directives(buildFixedCsp(ORIGIN));
    const perVisual = directives(buildCsp("svg", `${ORIGIN}/vendor/three.iife.js`));
    const changed = [...fixed.entries()]
      .filter(([name, value]) => perVisual.get(name) !== value)
      .map(([name]) => name);
    expect(changed).toEqual(["script-src", "font-src"]);
    expect(fixed.get("font-src")).toBe("data:");
    expect(perVisual.get("font-src")).toBe("'none'");
  });

  it("keeps the frame unable to reach the network or its parent", () => {
    const fixed = directives(buildFixedCsp(ORIGIN));
    expect(fixed.get("default-src")).toBe("'none'");
    expect(fixed.get("connect-src")).toBe("'none'");
    expect(fixed.get("frame-src")).toBe("'none'");
    expect(fixed.get("worker-src")).toBe("'none'");
    expect(fixed.get("object-src")).toBe("'none'");
    expect(fixed.get("base-uri")).toBe("'none'");
    expect(fixed.get("form-action")).toBe("'none'");
  });
});

describe("the origin is validated before it reaches a policy", () => {
  it.each([
    ["a semicolon, which would append a directive", "https://app.test;script-src *"],
    ["a space, which would append a source", "https://app.test *"],
    ["a quote", "https://app.test'"],
    ["a relative path", "/vendor"],
    ["a non-http scheme", "javascript:alert(1)"],
    ["nothing at all", ""],
  ])("rejects %s", (_name, origin) => {
    expect(() => buildFixedCsp(origin)).toThrow(InvalidSandboxOriginError);
  });

  it("accepts the localhost origin the dev server and Playwright actually use", () => {
    expect(() => buildFixedCsp("http://localhost:3000")).not.toThrow();
  });
});
