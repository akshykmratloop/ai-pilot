import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { E2E_DIR, playwrightPassingFiles, quietPrefixes } from "./playwright.mjs";

/**
 * The traceability gate's own fixtures, run by `node scripts/traceability.mjs --self-check`.
 *
 * `scripts/` is not a workspace package, so `pnpm -r test` never reaches it — the root `test`
 * script and CI's `verify` job run this instead, beside the bench's self-check.
 *
 * The case that most needs to be automatic is the third one. A spec whose only test is skipped
 * reports `ok: true`, so a reader that trusted `ok` would credit a file that ran nothing, and the
 * gate would go green over a requirement with no live test — the single failure it exists to catch.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FIXTURES = "scripts/traceability/fixtures";

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const readFixture = (name) => playwrightPassingFiles(ROOT, `${FIXTURES}/${name}`);

check("a report that exists is reported as present", () => {
  assert(readFixture("playwright-report.json").present === true, "should be present");
  assert(
    readFixture("playwright-empty.json").present === true,
    "an empty report is still a report",
  );
});

check("a file with a passing test is credited, at its repo-relative path", () => {
  const { files } = readFixture("playwright-report.json");
  assert(
    files.has(`${E2E_DIR}/fixture-pass.spec.ts`),
    `expected ${E2E_DIR}/fixture-pass.spec.ts, got [${[...files].join(", ")}]`,
  );
});

check("a file whose only test is skipped is NOT credited", () => {
  const { files } = readFixture("playwright-report.json");
  assert(
    !files.has(`${E2E_DIR}/fixture-skip.spec.ts`),
    "an all-skipped spec reports ok:true and must not count as a passing test",
  );
});

check("a spec inside a describe block is found", () => {
  const { files } = readFixture("playwright-report.json");
  assert(files.has(`${E2E_DIR}/fixture-nested.spec.ts`), "nested suites must be walked");
});

check("an empty report credits nothing and does not throw", () => {
  assert(readFixture("playwright-empty.json").files.size === 0, "no files from {}");
});

check("a report that is not there is absent, not an error", () => {
  const result = readFixture("no-such-report.json");
  assert(result.present === false, "should be absent");
  assert(result.files.size === 0, "absent means no files");
});

check("quietPrefixes silences the e2e directory only while the report is absent", () => {
  assert(quietPrefixes([], false).includes(E2E_DIR), "absent report should quiet e2e paths");
  assert(!quietPrefixes([], true).includes(E2E_DIR), "a present report must blame a failing spec");
  assert(
    quietPrefixes(["apps/api"], true).includes("apps/api"),
    "the vitest packages pass through either way",
  );
});

let failed = 0;
for (const { name, fn } of checks) {
  try {
    await fn();
    process.stdout.write(`  ok   ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stdout.write(`  FAIL ${name}\n       ${error.message}\n`);
  }
}
process.stdout.write(
  `\ntraceability self-check: ${checks.length - failed}/${checks.length} passed\n`,
);
process.exit(failed === 0 ? 0 : 1);
