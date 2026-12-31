/** Argument parsing for the bench, separated so run.mjs stays one responsibility. */

export const TARGETS = ["fake", "live"];
export const MAX_LESSONS = 50;

/** Exit 2: the caller asked for something the bench refuses, before any request is sent. */
export class BenchUsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "BenchUsageError";
  }
}

const integer = (raw, name, min, max) => {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new BenchUsageError(
      `--${name} must be a whole number from ${min} to ${max}, got "${raw}"`,
    );
  }
  return value;
};

function readFlags(argv) {
  const flags = new Map();
  let selfCheck = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--self-check") {
      selfCheck = true;
      continue;
    }
    if (!arg.startsWith("--")) throw new BenchUsageError(`Unexpected argument "${arg}"`);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      throw new BenchUsageError(`${arg} needs a value`);
    }
    flags.set(arg.slice(2), next);
    i += 1;
  }
  return { flags, selfCheck };
}

/**
 * `--target` is REQUIRED and has no default, so there is no forgot-the-flag path into a
 * paid run at all. `live` additionally needs BENCH_LIVE_CONFIRM=1 in the environment:
 * two independent gestures before this script can spend money.
 */
export function parseOptions(argv, env = {}) {
  const { flags, selfCheck } = readFlags(argv);
  if (selfCheck) return { selfCheck: true, target: "fake", lessons: 0, label: "self-check" };

  const target = flags.get("target");
  if (target === undefined) {
    throw new BenchUsageError(`--target is required (${TARGETS.join(" | ")}); there is no default`);
  }
  if (!TARGETS.includes(target)) {
    throw new BenchUsageError(`--target must be one of ${TARGETS.join(" | ")}, got "${target}"`);
  }
  if (target === "live" && env.BENCH_LIVE_CONFIRM !== "1") {
    throw new BenchUsageError(
      "--target live spends real money: set BENCH_LIVE_CONFIRM=1 to confirm",
    );
  }

  const lessons = flags.has("lessons")
    ? integer(flags.get("lessons"), "lessons", 1, MAX_LESSONS)
    : 3;
  const label = flags.get("label") ?? target;
  if (label.length > 60) throw new BenchUsageError("--label must be at most 60 characters");

  return { selfCheck: false, target, lessons, label };
}

export const USAGE = `Usage: node scripts/bench/run.mjs --target fake|live [--lessons N] [--label text]
       node scripts/bench/run.mjs --self-check

  --target      REQUIRED. "fake" uses the in-process double and spends nothing.
                "live" calls the real vendor and also needs BENCH_LIVE_CONFIRM=1.
  --lessons     How many lessons to run serially. Default 3, maximum ${MAX_LESSONS}.
  --label       Recorded in the baseline so two runs of a month can be told apart.
  --self-check  Run this script's own fixtures and exit. No server, no requests.

Exit codes: 0 ok · 1 a lesson failed or the run halted · 2 bad usage.`;
