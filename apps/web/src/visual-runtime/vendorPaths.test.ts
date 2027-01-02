// @vitest-environment node
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { THREE_VENDOR_PATH as REEXPORTED } from "./prepareVisual";
import {
  BOARD_VENDOR_PATH,
  CHART_VENDOR_PATH,
  KATEX_VENDOR_PATH,
  THREE_VENDOR_PATH,
  VENDOR_SCRIPT_PATHS,
} from "./vendorPaths.mjs";

/**
 * The fixed CSP names its script URLs literally, so a renamed build artifact is the one way a
 * "fixed" CSP gets un-fixed — and the failure arrives as a blank board in a browser, not as a red
 * test. These assertions are what keep the policy, the build scripts and the documents reading one
 * set of strings.
 *
 * The grep half matters more than the equality half: equality proves the constants are what we
 * think, while the grep proves nobody kept a private copy. `domSafety.test.ts` guards `dom.ts` the
 * same way, for the same reason.
 */

const WEB_ROOT = join(import.meta.dirname, "..", "..");

async function scriptSource(name: string): Promise<string> {
  return readFile(join(WEB_ROOT, "scripts", name), "utf8");
}

describe("the vendored script paths", () => {
  it("are the four the fixed CSP permits, in one frozen list", () => {
    expect(VENDOR_SCRIPT_PATHS).toEqual([
      BOARD_VENDOR_PATH,
      CHART_VENDOR_PATH,
      KATEX_VENDOR_PATH,
      THREE_VENDOR_PATH,
    ]);
    expect(Object.isFrozen(VENDOR_SCRIPT_PATHS)).toBe(true);
  });

  it("are all same-origin absolute paths to an IIFE we build", () => {
    for (const path of VENDOR_SCRIPT_PATHS) {
      expect(path, path).toMatch(/^\/vendor\/[a-z0-9-]+\.iife\.js$/);
    }
    expect(new Set(VENDOR_SCRIPT_PATHS).size).toBe(VENDOR_SCRIPT_PATHS.length);
  });

  it("is the same string `prepareVisual` serves the HTML path", () => {
    // A second literal there is exactly the drift this module exists to prevent, and the HTML
    // path's frame would keep working while the persistent frame's CSP named a stale file.
    expect(REEXPORTED).toBe(THREE_VENDOR_PATH);
  });
});

describe("the build scripts derive their output path rather than spelling it", () => {
  it.each([
    ["build-board.mjs", "BOARD_VENDOR_PATH"],
    ["build-three.mjs", "THREE_VENDOR_PATH"],
  ])("%s imports %s from vendorPaths", async (file, constant) => {
    const source = await scriptSource(file);
    expect(source).toContain("vendorPaths.mjs");
    expect(source).toContain(constant);
  });

  it.each(["build-board.mjs", "build-three.mjs"])(
    "%s contains no hardcoded vendor artifact name",
    async (file) => {
      const source = await scriptSource(file);
      // Comments are stripped first: both headers NAME the constant they read, and a header that
      // explains the rule must not be what breaks it.
      const code = source.replace(/^\s*\/\/.*$/gm, "");
      expect(code).not.toMatch(/["'][^"']*\.iife\.js["']/);
      expect(code).not.toMatch(/["']vendor["']/);
    },
  );
});
