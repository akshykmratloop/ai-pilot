#!/usr/bin/env node
/**
 * The V1–V13 traceability gate (plan §6, requirement J4).
 *
 * Reads the vitest JSON reports the CI test step writes and checks that every row of the
 * verification matrix either names test files that exist and pass, or says which task owes it.
 * `scripts/traceability/matrix.mjs` holds the matrix and the reasoning; this file only checks it.
 *
 * **It is not a coverage gate and does not pretend to be.** Most rows are owed to phases that have
 * not started, and a gate that counted only green rows would have nothing to say until Phase 4. What
 * it catches is the failure this project can actually have: a requirement quietly losing its last
 * test to a rename, a file move or a deletion, while the markdown table in the plan still claims it.
 *
 * Usage:
 *   pnpm test:report        # runs every suite and writes one JSON report per package
 *   pnpm traceability       # this gate
 *   pnpm test:traceability  # this gate's own fixtures; no suite, no browser
 *
 * Exit 0 when every row is accounted for, 1 otherwise. `--json` prints the result as JSON instead.
 *
 * **Browser rows.** Vitest reports cannot see Playwright, so a row naming `apps/web/e2e/*.spec.ts`
 * would be called broken by a gate that only read them. `traceability/playwright.mjs` reads the
 * browser report when one exists. When it does not — every local run and every CI `verify` job,
 * which is a prerequisite of `e2e` — those paths are quiet rather than blamed, and `existsSync`
 * still catches a renamed or deleted spec. The trade is that `verify` alone credits a browser row
 * on its file existing; CI closes that by running this gate a second time inside the `e2e` job,
 * where both reports are present. The summary line says which of the two ran.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MATRIX } from "./traceability/matrix.mjs";
import { playwrightPassingFiles, quietPrefixes } from "./traceability/playwright.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The workspace packages that run tests; each leaves one report at its own root. */
const PACKAGES = ["packages/protocol", "apps/api", "apps/web"];

const REPORT_HINT = "run `pnpm test:report` first";

/**
 * Every test file that had at least one PASSING test, repo-relative with forward slashes.
 *
 * A file whose suite failed to collect appears in the report with no passing assertions, which is
 * exactly the case this gate must catch: the file still exists, so `existsSync` alone would call
 * the row satisfied while the requirement it covers is unverified.
 */
function passingFiles() {
  const files = new Set();
  const missing = [];
  for (const pkg of PACKAGES) {
    const path = join(ROOT, pkg, ".vitest-report.json");
    if (!existsSync(path)) {
      missing.push(pkg);
      continue;
    }
    const report = JSON.parse(readFileSync(path, "utf8"));
    for (const suite of report.testResults ?? []) {
      const passed = (suite.assertionResults ?? []).some((a) => a.status === "passed");
      if (passed && typeof suite.name === "string") {
        files.add(relative(ROOT, suite.name).replaceAll("\\", "/"));
      }
    }
  }
  return { files, missing };
}

/** @returns {{id: string, state: "covered"|"owed"|"broken", problems: string[]}} */
function checkRow(row, passing, quiet) {
  const problems = [];
  for (const file of row.satisfiedBy) {
    // A file under a prefix whose report is absent is not evidence of anything either way, and
    // saying "no passing test in it" would blame the file for a missing report. For a vitest
    // package the absent report is already a top-level failure, so this stays quiet about it; for
    // `apps/web/e2e` it is the normal state of this job (see the header), so it stays quiet too.
    const unreported = quiet.some((prefix) => file.startsWith(`${prefix}/`));
    if (!existsSync(join(ROOT, file))) {
      problems.push(`${file} — named by the matrix but not in the repo`);
    } else if (!unreported && !passing.has(file)) {
      problems.push(`${file} — exists, but no passing test in it`);
    }
  }
  if (row.satisfiedBy.length === 0 && row.owes.length === 0) {
    problems.push("no test files and nothing owed — a row must say one or the other");
  }
  for (const owed of row.owes) {
    if (!owed.task || !owed.what)
      problems.push("an `owes` entry is missing its task or its reason");
  }
  const state = problems.length > 0 ? "broken" : row.satisfiedBy.length > 0 ? "covered" : "owed";
  return { id: row.id, state, problems };
}

function checkMatrixShape() {
  const problems = [];
  const expected = Array.from({ length: 13 }, (_, i) => `V${i + 1}`);
  const seen = MATRIX.map((row) => row.id);
  for (const id of expected) {
    if (!seen.includes(id)) problems.push(`${id} is missing from the matrix`);
  }
  for (const id of seen) {
    if (!expected.includes(id)) problems.push(`${id} is not one of V1–V13`);
  }
  if (new Set(seen).size !== seen.length) problems.push("the matrix lists an id twice");
  return problems;
}

function report(rows, shapeProblems, missingReports, browserPresent) {
  const lines = [];
  lines.push("V1–V13 traceability\n");
  for (const row of MATRIX) {
    const result = rows.find((r) => r.id === row.id);
    const mark = result.state === "covered" ? "OK  " : result.state === "owed" ? "OWED" : "FAIL";
    const detail =
      result.state === "covered"
        ? `${row.satisfiedBy.length} file(s)${row.owes.length > 0 ? `, ${row.owes.length} layer(s) still owed` : ""}`
        : result.state === "owed"
          ? `owed to ${row.owes.map((o) => o.task).join(", ")}`
          : "see below";
    lines.push(`  ${mark}  ${row.id.padEnd(3)}  ${row.area}`);
    lines.push(`        ${detail}`);
  }
  const broken = rows.filter((r) => r.state === "broken");
  if (broken.length > 0) {
    lines.push("\nProblems:");
    for (const row of broken) {
      for (const problem of row.problems) lines.push(`  ${row.id}: ${problem}`);
    }
  }
  if (shapeProblems.length > 0) {
    lines.push("\nMatrix shape:");
    for (const problem of shapeProblems) lines.push(`  ${problem}`);
  }
  if (missingReports.length > 0) {
    lines.push(`\nNo vitest report for: ${missingReports.join(", ")}`);
    lines.push(`  ${REPORT_HINT}`);
  }
  const covered = rows.filter((r) => r.state === "covered").length;
  const owed = rows.filter((r) => r.state === "owed").length;
  lines.push(`\n${covered} covered, ${owed} owed, ${broken.length} broken, of ${MATRIX.length}.`);
  lines.push(`browser report: ${browserPresent ? "present" : "absent"}.`);
  return lines.join("\n");
}

function main() {
  const { files, missing } = passingFiles();
  const browser = playwrightPassingFiles(ROOT);
  for (const file of browser.files) files.add(file);
  const shapeProblems = checkMatrixShape();
  const rows = MATRIX.map((row) => checkRow(row, files, quietPrefixes(missing, browser.present)));
  // A missing report is a failure, not an excuse: without it a `satisfiedBy` file that exists but
  // never ran would pass as covered, which is the one thing this gate is here to notice.
  const ok =
    shapeProblems.length === 0 && missing.length === 0 && !rows.some((r) => r.state === "broken");

  // `process.stdout.write`, not `console`, to match `scripts/bench/*.mjs`: eslint.config.mjs
  // lists this directory's permitted globals by name on purpose, and widening that list to
  // print a table is the wrong trade.
  const out = process.argv.includes("--json")
    ? JSON.stringify(
        { ok, rows, shapeProblems, missingReports: missing, browserReport: browser.present },
        null,
        2,
      )
    : report(rows, shapeProblems, missing, browser.present);
  process.stdout.write(`${out}\n`);
  process.exitCode = ok ? 0 : 1;
}

// `--self-check` short-circuits every other flag, as `scripts/bench/options.mjs` does: it reads
// committed fixtures, touches no report and answers only for this gate's own code.
if (process.argv.includes("--self-check")) await import("./traceability/selfcheck.mjs");
else main();
