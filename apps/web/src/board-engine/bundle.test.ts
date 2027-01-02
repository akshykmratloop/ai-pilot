// @vitest-environment node
import { build } from "esbuild";
import { join } from "node:path";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

/**
 * The byte budget §3.1 promises and §3.11 sizes, asserted by building the bundle here.
 *
 * Built IN THIS TEST rather than read off disk, because an artifact-reading test passes vacuously on
 * a clean checkout and silently measures a stale file on a dirty one. esbuild is already a
 * devDependency (`scripts/build-three.mjs` uses it), so this costs a second of CI and needs no build
 * ordering.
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
 * What the four not-yet-vendored libraries cost, from §3.11's own measured figures:
 * rough 8.9 + dagre 17.6 + d3-hierarchy 5.8 + venn 8.0 = 40.3 KB gzip.
 *
 * Subtracted so this test fails when the ENGINE grows into space the libraries are owed, rather than
 * only when the total is already blown — at which point the fix is a rewrite, not a trim.
 */
const RESERVED_FOR_VENDORS_BYTES = Math.ceil(40.3 * 1024);
const ENGINE_BUDGET_BYTES = TOTAL_BUDGET_BYTES - RESERVED_FOR_VENDORS_BYTES;

async function bundle(): Promise<string> {
  const result = await build({
    entryPoints: [ENTRY],
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "AriaBoard",
    platform: "browser",
    target: ["es2020"],
    legalComments: "none",
    logLevel: "silent",
    write: false,
  });
  const output = result.outputFiles[0];
  expect(output, "esbuild produced no output").toBeDefined();
  return output?.text ?? "";
}

// Top level, not inside `describe`: Vitest collects tests synchronously, so an async describe
// callback registers none of them and the file reports "no tests" — which is how this was caught.
const code = await bundle();
const gzipped = gzipSync(Buffer.from(code, "utf8")).length;

describe("the board bundle fits its budget", () => {
  it("bundles at all, which is the thing a barrel typo breaks first", () => {
    expect(code.length).toBeGreaterThan(1_000);
  });

  it(`stays inside the engine's share of the 120 KB gzip budget`, () => {
    // Reported either way: slice 2b needs to know the headroom before it vendors rough.js.
    const report = `engine ${(gzipped / 1024).toFixed(1)} KB gz of ${(ENGINE_BUDGET_BYTES / 1024).toFixed(1)} KB`;
    expect(gzipped, report).toBeLessThanOrEqual(ENGINE_BUDGET_BYTES);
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
