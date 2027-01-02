// @vitest-environment node
import { join } from "node:path";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildVendorBundle } from "../../scripts/bundleOptions.mjs";

/**
 * The byte budget §3.1 promises and §3.11 sizes, asserted by building the bundle here.
 *
 * Built IN THIS TEST rather than read off disk, because an artifact-reading test passes vacuously on
 * a clean checkout and silently measures a stale file on a dirty one. esbuild is already a
 * devDependency (`scripts/build-three.mjs` uses it), so this costs a second of CI and needs no build
 * ordering.
 *
 * Built through **`scripts/bundleOptions.mjs`, the same options `build-board.mjs` serves from**. Its
 * own copy of the options would measure a file nobody serves: no licence banner, so a budget number
 * wrong by however many bytes the notices cost, and no way to assert the notice is in the artifact.
 *
 * What the budget is for: `board.iife.js` is EAGER inside the sandbox, so every byte here is a byte
 * the student waits for before the first stroke appears (B1, B3). §3.11 caps the engine plus
 * rough.js, dagre, d3-hierarchy and venn at 120 KB gzip together — so the engine alone must leave
 * room for the four vendored libraries that slices 2b and 1.8b add. `importHygiene.test.ts` guards
 * the single biggest way to blow it (a value import of the Zod-bearing protocol barrel); this
 * measures the result.
 */

const ENTRY = join(import.meta.dirname, "index.ts");

/** §3.11: the eager board bundle, engine + rough + dagre + d3-hierarchy + venn, gzipped. */
const TOTAL_BUDGET_BYTES = 120 * 1024;

/**
 * What the three STILL not-vendored libraries cost, from §3.11's own measured figures:
 * dagre 17.6 + d3-hierarchy 5.8 + venn 8.0 = 31.4 KB gzip.
 *
 * Re-apportioned in slice 2c, not merely re-measured: rough.js is now IN this bundle, so its 8.9 KB
 * moved out of the reserve and into what is measured here. Subtracted so this test fails when the
 * engine grows into space the remaining libraries are owed, rather than only when the total is
 * already blown — at which point the fix is a rewrite, not a trim.
 *
 * **Measured at the moment rough landed, stated rather than rounded in our favour:** engine alone
 * 12.6 KB gz · engine + rough 21.7 · engine + rough + the licence banner **22.5 of 88.6**. So rough
 * costs **9.1 KB**, 0.2 KB more than §3.11's 8.9 KB whole-library figure, and the banner costs 0.8 KB
 * for 5.3 KB of licence text. The overrun comes out of the engine's own 66 KB of headroom rather than
 * out of the three libraries still owed room, which is why the reserve above is not re-cut.
 */
const RESERVED_FOR_VENDORS_BYTES = Math.ceil(31.4 * 1024);
const ENGINE_BUDGET_BYTES = TOTAL_BUDGET_BYTES - RESERVED_FOR_VENDORS_BYTES;

// Top level, not inside `describe`: Vitest collects tests synchronously, so an async describe
// callback registers none of them and the file reports "no tests" — which is how this was caught.
const built = await buildVendorBundle({ entryPoints: [ENTRY], globalName: "AriaBoard" });
const code = built.code ?? "";
const gzipped = gzipSync(Buffer.from(code, "utf8")).length;

describe("the board bundle fits its budget", () => {
  it("bundles at all, which is the thing a barrel typo breaks first", () => {
    expect(code.length).toBeGreaterThan(1_000);
  });

  it(`stays inside the engine's share of the 120 KB gzip budget`, () => {
    // Reported either way, because the next slice needs the headroom before it vendors a layout lib.
    const report = `engine + rough ${(gzipped / 1024).toFixed(1)} KB gz of ${(ENGINE_BUDGET_BYTES / 1024).toFixed(1)} KB`;
    expect(gzipped, report).toBeLessThanOrEqual(ENGINE_BUDGET_BYTES);
  });

  /**
   * rough is IN this bundle and its facades are NOT, which is D1 asserted on the artifact.
   *
   * `rough.svg()` and `rough.canvas()` create their own elements and bake literal colours onto them,
   * so importing either would put DOM writes outside `dom.ts` and hex outside the palette. A grep for
   * "rough.svg" cannot see that in minified output; the metafile's input list can.
   */
  it("bundles rough's generator and neither of its DOM facades", () => {
    const inputs = Object.keys(built.metafile.inputs);
    expect(inputs.some((path) => path.includes("roughjs/bin/generator"))).toBe(true);
    expect(inputs.filter((path) => /roughjs\/bin\/(svg|canvas|rough)\.js$/.test(path))).toEqual([]);
    expect(code).not.toContain("getContext(");
  });

  it("is nowhere near the total budget on its own", () => {
    expect(gzipped).toBeLessThanOrEqual(TOTAL_BUDGET_BYTES);
  });

  /**
   * The budget's real enemy, checked in the built output rather than in the sources.
   *
   * `importHygiene.test.ts` greps for the import; this proves none arrived by another route — a
   * transitive dependency, a barrel re-export, or a `require` esbuild resolved.
   */
  it("contains no Zod at all, by any route", () => {
    expect(code).not.toContain("ZodError");
    expect(code).not.toContain("invalid_union_discriminator");
    expect(code).not.toMatch(/\$ZodType|_zod\b/);
  });

  /** React in the sandbox would be the other way to blow the budget without noticing. */
  it("pulls in no React and no Next runtime", () => {
    expect(code).not.toContain("react-dom");
    expect(code).not.toContain("__NEXT_DATA__");
  });
});

describe("the bundle carries the licences of what it bundles", () => {
  /**
   * Asserted on the ARTIFACT, because a test that only checks `vendor-licences/` proves a directory
   * exists, not that anything we serve carries a notice. `vendorLicences.test.ts` owns completeness
   * of the committed set; this owns "it reached the file".
   */
  it("opens with a legal comment whenever it bundles a third-party package", () => {
    if (built.packages.length === 0) {
      expect(code.startsWith("/*!"), "no vendors bundled yet, so no banner is expected").toBe(
        false,
      );
      return;
    }
    expect(code.startsWith("/*!")).toBe(true);
    for (const pkg of built.packages) {
      expect(code, pkg.name).toContain(`${pkg.name} ${pkg.version} (${pkg.license})`);
      expect(code).toContain("MIT");
    }
  });
});

describe("the bundle runs as an IIFE in a bare browser-like context", () => {
  /**
   * Evaluated in a VM with no DOM, which is what a `srcdoc` frame looks like before the parent sends
   * anything. The engine must LOAD without a document — it takes one as an argument — so a top-level
   * `document` reference would be a crash on the first stroke, not a test failure here.
   */
  it("defines its global and exposes the frame's entry points", () => {
    const sandbox: Record<string, unknown> = { console };
    sandbox.self = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox, { filename: "board.iife.js" });

    const board = sandbox.AriaBoard as Record<string, unknown> | undefined;
    expect(board, "global AriaBoard was not defined").toBeDefined();
    for (const name of ["parseScene", "render", "restyle", "presetFor", "boundLabel", "connect"]) {
      expect(typeof board?.[name], `AriaBoard.${name}`).toBe("function");
    }
  });
});
