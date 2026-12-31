import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BenchUsageError, USAGE, parseOptions } from "./options.mjs";
import { runLesson } from "./lesson.mjs";
import { startApi } from "./server.mjs";

/**
 * Runs N lessons serially against an API this script starts itself, and records the
 * server's own per-lesson timing line beside the client's SSE arrival times.
 *
 * Serial on purpose: the per-step `msSinceStepText` figure is only drawing cost while
 * nothing queued, and two lessons at once would make every number a queue measurement
 * instead.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const BASELINE_DIR = join(HERE, "..", "..", "docs", "benchmarks");
/** Two consecutive failures mean something is broken, not flaky; stop burning the budget. */
const HALT_AFTER_FAILURES = 2;

const median = (values) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};

/** `--lessons N` cycles the topic list, and the mapping is recorded so runs are comparable. */
const topicFor = (topics, index) => topics[index % topics.length];

/**
 * `step(ms)` is the first `plan_step` and is the column to read: it is when the student is
 * first taught anything. `plan(ms)` is now when the plan is COMPLETE, which the streaming
 * planner moved to the END of the class's first half — it is kept so a run can be compared
 * with an older baseline, not because it is the headline any more.
 */
function table(rows) {
  const header = "  #  outcome   step(ms)  plan(ms)  picture(ms)  done(ms)  pics  failed";
  const lines = rows.map((row, index) => {
    const value = (ms) => String(ms ?? "-").padStart(8);
    return [
      `  ${String(index + 1).padStart(2)}`,
      row.outcome.padEnd(9),
      value(row.marks.msToFirstStep),
      value(row.marks.msToPlan),
      value(row.marks.msToFirstPicture).padStart(11),
      value(row.marks.msToDone),
      String(row.marks.pictures).padStart(5),
      String(row.marks.picturesFailed).padStart(7),
    ].join(" ");
  });
  return [header, ...lines].join("\n");
}

async function writeBaseline(baseline) {
  await mkdir(BASELINE_DIR, { recursive: true });
  const month = baseline.startedAt.slice(0, 7);
  const path = join(BASELINE_DIR, `${month}-${baseline.label}.json`);
  // One file per month PER LABEL, and a second run of the same label refuses rather than
  // overwriting: a baseline that can be silently replaced is not a baseline.
  try {
    await readFile(path, "utf8");
    return { path, written: false };
  } catch {
    await writeFile(path, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
    return { path, written: true };
  }
}

async function main() {
  const options = parseOptions(process.argv.slice(2), process.env);
  // The fixtures run on import and exit with their own status: no server, no requests.
  if (options.selfCheck) {
    await import("./selfcheck.mjs");
    return 0;
  }
  const topics = JSON.parse(await readFile(join(HERE, "topics.json"), "utf8"));

  process.stdout.write(`bench: ${options.lessons} lesson(s), target ${options.target}\n`);
  const api = await startApi(options.target, process.env);
  const rows = [];
  let consecutiveFailures = 0;
  let halted = null;

  try {
    for (let i = 0; i < options.lessons; i += 1) {
      const { topic, level } = topicFor(topics, i);
      const row = await runLesson(api.baseUrl, topic, level);
      rows.push(row);
      consecutiveFailures = row.outcome === "done" ? 0 : consecutiveFailures + 1;
      if (consecutiveFailures >= HALT_AFTER_FAILURES) {
        halted = `${HALT_AFTER_FAILURES} lessons failed in a row`;
        break;
      }
    }
  } finally {
    await api.stop();
  }

  const done = rows.filter((row) => row.outcome === "done");
  const baseline = {
    startedAt: new Date().toISOString(),
    label: options.label,
    target: options.target,
    lessonsRequested: options.lessons,
    lessonsRun: rows.length,
    lessonsDone: done.length,
    // Named so a future reader can tell a budget stop from a vendor outage.
    haltReason: halted,
    topicCycle: topics.length,
    client: {
      // The headline. `msToPlanMedian` is kept beside it and now means "plan complete".
      msToFirstStepMedian: median(
        done.map((row) => row.marks.msToFirstStep).filter((ms) => ms !== null),
      ),
      msToPlanMedian: median(done.map((row) => row.marks.msToPlan).filter((ms) => ms !== null)),
      msToFirstPictureMedian: median(
        done.map((row) => row.marks.msToFirstPicture).filter((ms) => ms !== null),
      ),
      msToDoneMedian: median(done.map((row) => row.marks.msToDone).filter((ms) => ms !== null)),
      picturesFailed: rows.reduce((sum, row) => sum + row.marks.picturesFailed, 0),
    },
    // The primary source. Client figures above include network and SSE flush and exclude
    // every server-internal phase, so the two will not agree and are not meant to.
    server: api.timings,
    retries: api.retries(),
  };

  process.stdout.write(`\n${table(rows)}\n\n`);
  const { path, written } = await writeBaseline(baseline);
  process.stdout.write(
    written
      ? `baseline written: ${path}\n`
      : `baseline NOT written (already exists): ${path}\n  re-run with a different --label\n`,
  );
  if (halted !== null) process.stdout.write(`halted: ${halted}\n`);
  return halted === null && done.length === rows.length && rows.length > 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    if (error instanceof BenchUsageError) {
      process.stderr.write(`${error.message}\n\n${USAGE}\n`);
      process.exit(2);
    }
    process.stderr.write(`bench failed: ${error.message}\n`);
    process.exit(1);
  },
);
