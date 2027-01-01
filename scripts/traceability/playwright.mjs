/**
 * Reading Playwright's JSON report for the V1–V13 gate.
 *
 * The gate's whole job is to notice a requirement losing its last test. Vitest reports answer that
 * for unit and integration tests; this answers it for the browser layer, so a row may name an
 * `apps/web/e2e/*.spec.ts` file without the gate calling it broken.
 *
 * Two shapes are deliberate, and both were read off a real report rather than assumed:
 *
 * 1. **A spec's passing signal is `tests[].results[].status === "passed"`, never `spec.ok`.** A spec
 *    whose only test is `test.skip`/`test.fixme` still reports `ok: true`, so keying on `ok` would
 *    credit a file that ran nothing — exactly the failure the vitest path catches at
 *    `traceability.mjs:51` with the same `.some(... === "passed")` rule.
 * 2. **The repo-relative path comes from the report, not from a hardcoded prefix.** `config.rootDir`
 *    is the absolute test directory and `spec.file` is relative to it, so a second project or a
 *    moved `testDir` keeps working. `resolve` rather than `join` is what makes that true in both
 *    directions: an absolute `rootDir` (every real report) wins over `root`, while a relative one
 *    (the self-check fixtures) resolves against the repo root and stays portable across machines.
 */

import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/** Where `apps/web/playwright.config.ts` points its JSON reporter. */
export const PLAYWRIGHT_REPORT = "apps/web/test-results/playwright-results.json";

/** The one directory whose `satisfiedBy` entries are browser tests rather than vitest tests. */
export const E2E_DIR = "apps/web/e2e";

/** Every spec in the tree, flattened; `describe` blocks nest as `suites[].suites[]`. */
function collectSpecs(suites) {
  const specs = [];
  for (const suite of suites ?? []) {
    specs.push(...(suite.specs ?? []));
    specs.push(...collectSpecs(suite.suites));
  }
  return specs;
}

/**
 * @returns {{files: Set<string>, present: boolean}} repo-relative files with ≥ 1 passing browser
 * test, and whether a report was there to read at all. A missing report is not an error: the gate
 * runs in CI's `verify` job, which is a prerequisite of `e2e`, so most runs have none.
 */
export function playwrightPassingFiles(root, reportPath = PLAYWRIGHT_REPORT) {
  const path = join(root, reportPath);
  if (!existsSync(path)) return { files: new Set(), present: false };

  const report = JSON.parse(readFileSync(path, "utf8"));
  const rootDir = report.config?.rootDir ?? "";
  const files = new Set();
  for (const spec of collectSpecs(report.suites)) {
    if (typeof spec.file !== "string") continue;
    const passed = (spec.tests ?? []).some((test) =>
      (test.results ?? []).some((result) => result.status === "passed"),
    );
    if (passed) files.add(relative(root, resolve(root, rootDir, spec.file)).replaceAll("\\", "/"));
  }
  return { files, present: true };
}

/**
 * Path prefixes `checkRow` must not blame for having no passing test.
 *
 * Kept separate from the vitest `missing` list that decides the gate's exit code, because the two
 * absences mean different things: a missing vitest report **fails** the gate (`traceability.mjs`
 * `ok`), while a missing browser report is the normal state of the `verify` job and only means the
 * browser rows are unreported this run. `existsSync` still guards their names either way.
 */
export function quietPrefixes(missingPackages, present) {
  return present ? [...missingPackages] : [...missingPackages, E2E_DIR];
}
