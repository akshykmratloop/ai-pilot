// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The board engine is compiled into `board.iife.js`, whose whole eager budget is 120 KB gzip
 * (§3.11). `@aipilot/protocol` imports Zod on its first line, so one careless value import from it
 * would pull a schema library into the sandbox and spend most of that budget on code the frame
 * cannot use — the board validates bridge messages by hand precisely because Zod is not there.
 *
 * So the valid preset and language sets arrive as parser OPTIONS instead, and this test is what
 * keeps that true as the engine grows. It is the same acceptance shape §3.5 uses for
 * `grep -r deepgram apps/web/src --exclude-dir=providers`, and it is about import hygiene rather
 * than environment selection, so it does not conflict with the vitest config's "never a grep" note.
 *
 * Test files are exempt: they run in node, not in the frame, and building the option sets from
 * `STYLE_IDS` and `LANG_CODES` is exactly how a caller is meant to do it.
 */

const ENGINE_DIR = join(import.meta.dirname, ".");

/**
 * Recursive, and that is load-bearing rather than tidy.
 *
 * A non-recursive listing only guards the files that happen to sit at the top of this directory.
 * The renderers and presets arrive in `renderers/` and `presets/` subdirectories, so a
 * `presets/index.ts` importing `STYLE_IDS` from the protocol barrel would have passed this test
 * while pulling Zod into the 120 KB board bundle — the exact thing the test exists to prevent.
 */
function sourceFiles(): string[] {
  return readdirSync(ENGINE_DIR, { recursive: true, encoding: "utf8" })
    .map((name) => name.replace(/\\/g, "/"))
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));
}

/** Matches `import … from "@aipilot/protocol"` but not `import type … from` it. */
const VALUE_IMPORT = /import\s+(?!type\s)[^;]*?from\s+["']@aipilot\/protocol["']/s;

describe("board-engine import hygiene", () => {
  it("has source files to check, so a rename cannot make this test vacuous", () => {
    const files = sourceFiles();
    expect(files.length).toBeGreaterThanOrEqual(20);
    expect(files).toContain("parser.ts");
  });

  it.each(sourceFiles())("%s has no value import of the protocol barrel", (name) => {
    const source = readFileSync(join(ENGINE_DIR, name), "utf8");
    expect(VALUE_IMPORT.test(source)).toBe(false);
  });

  /** The regex has to let a type-only import through, or the rule is untestable in practice. */
  it("distinguishes a type-only import from a value one", () => {
    expect(VALUE_IMPORT.test('import type { Scene } from "@aipilot/protocol";')).toBe(false);
    expect(VALUE_IMPORT.test('import { STYLE_IDS } from "@aipilot/protocol";')).toBe(true);
    expect(VALUE_IMPORT.test('import { z } from "zod";')).toBe(false);
  });

  it("finds no direct zod import either, which is the thing the budget is actually about", () => {
    for (const name of sourceFiles()) {
      const source = readFileSync(join(ENGINE_DIR, name), "utf8");
      expect(source.includes('from "zod"')).toBe(false);
    }
  });
});
