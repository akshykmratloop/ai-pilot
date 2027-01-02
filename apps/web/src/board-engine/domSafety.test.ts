// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Keeps markup out of the board engine as the directory grows.
 *
 * `dom.ts` exposes no API that could take markup, but nothing stops a later file from reaching for
 * `innerHTML` directly — and that file would look perfectly ordinary in review. This is the same
 * acceptance shape as `importHygiene.test.ts` and as §3.5's
 * `grep -r deepgram apps/web/src --exclude-dir=providers`: a property of the directory, asserted
 * over the directory.
 *
 * Recursive for the reason the import guard is: the renderers and presets live in subdirectories, so
 * a non-recursive listing would guard only the files that happen to sit at the top today.
 */

const ENGINE_DIR = join(import.meta.dirname, ".");

/**
 * Writable markup sinks, written as the property access or call they would actually be.
 *
 * The dotted form matters: `dom.ts`'s own docblock has to NAME these to explain why it does not use
 * them, and the first draft of this test failed on that prose. A test that cannot survive a file
 * documenting the rule it enforces is a test people delete.
 */
const MARKUP_SINKS = [".innerHTML", ".outerHTML", ".insertAdjacentHTML", "document.write"];

function sourceFiles(): string[] {
  return readdirSync(ENGINE_DIR, { recursive: true, encoding: "utf8" })
    .map((name) => name.replace(/\\/g, "/"))
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));
}

/**
 * The file with its comments removed, so this asserts about code rather than about prose.
 *
 * Block comments go wholesale; line comments only when the `//` starts the line, because
 * `"http://www.w3.org/2000/svg"` is real code in `dom.ts` and a naive `//` strip would truncate it.
 * Code hidden inside a comment does not run, so stripping can only ever hide a non-problem.
 */
function codeOf(name: string): string {
  return readFileSync(join(ENGINE_DIR, name), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("the board engine writes no markup", () => {
  it("has source files to check, so a rename cannot make this test vacuous", () => {
    expect(sourceFiles().length).toBeGreaterThanOrEqual(20);
  });

  it.each(MARKUP_SINKS)("no source file uses %s", (sink) => {
    const offenders = sourceFiles().filter((name) => codeOf(name).includes(sink));
    expect(offenders).toEqual([]);
  });

  /**
   * `setAttribute` itself is not forbidden — `dom.ts` has to call it — but only there, behind the
   * whitelist. A second caller would be a second, unguarded attribute surface.
   */
  it("calls setAttribute only from dom.ts, where the whitelist is", () => {
    const offenders = sourceFiles().filter(
      (name) => name !== "dom.ts" && codeOf(name).includes(".setAttribute("),
    );
    expect(offenders).toEqual([]);
  });

  /** Same argument for custom properties: `setVar` is the one route, so `setProperty` lives there. */
  it("calls style.setProperty only from dom.ts", () => {
    const offenders = sourceFiles().filter(
      (name) => name !== "dom.ts" && codeOf(name).includes("setProperty("),
    );
    expect(offenders).toEqual([]);
  });

  /** The stripper must not be so eager that the whole suite passes vacuously. */
  it("strips comments without emptying the file", () => {
    const code = codeOf("dom.ts");
    expect(code).toContain("export function setAttr");
    expect(code).toContain("http://www.w3.org/2000/svg");
    expect(code).not.toContain("§3.1");
  });
});
