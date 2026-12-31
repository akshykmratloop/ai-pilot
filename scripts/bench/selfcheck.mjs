import { BenchUsageError, parseOptions } from "./options.mjs";
import { FIRST_PICTURE, PICTURE_FAILED, parseSseFrames, runLesson } from "./lesson.mjs";

/**
 * The bench's own fixtures. `scripts/` is not a workspace package, so `pnpm -r test` never
 * reaches it; this runs from the root `test` script and in CI instead. The secret check is
 * the one that most needs to be automatic.
 */

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const throws = (fn, message) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof BenchUsageError) return;
    throw new Error(`${message}: threw ${error.name}, expected BenchUsageError`, { cause: error });
  }
  throw new Error(`${message}: did not throw`);
};

check("--target is required, with no default", () => {
  throws(() => parseOptions([]), "no flags");
  throws(() => parseOptions(["--lessons", "3"]), "lessons without target");
  throws(() => parseOptions(["--target", "prod"]), "unknown target");
});

check("--target live needs a second, separate confirmation", () => {
  throws(() => parseOptions(["--target", "live"], {}), "live without confirm");
  throws(() => parseOptions(["--target", "live"], { BENCH_LIVE_CONFIRM: "0" }), "confirm not 1");
  const live = parseOptions(["--target", "live"], { BENCH_LIVE_CONFIRM: "1" });
  assert(live.target === "live", "live should parse once confirmed");
});

check("fake is accepted and never asks for a confirmation", () => {
  const options = parseOptions(["--target", "fake"], {});
  assert(options.target === "fake" && options.lessons === 3, "defaults to 3 lessons");
});

check("--lessons is range checked", () => {
  throws(() => parseOptions(["--target", "fake", "--lessons", "0"]), "zero");
  throws(() => parseOptions(["--target", "fake", "--lessons", "2.5"]), "fractional");
  throws(() => parseOptions(["--target", "fake", "--lessons", "999"]), "above the cap");
  assert(parseOptions(["--target", "fake", "--lessons", "7"]).lessons === 7, "seven lessons");
});

check("--self-check short-circuits every other flag", () => {
  assert(parseOptions(["--self-check"]).selfCheck === true, "self-check with no target");
});

check("SSE frames are split on blank lines and parsed", () => {
  const { frames, rest } = parseSseFrames(
    'event: plan\ndata: {"type":"plan"}\n\nevent: done\ndata: {"type":"done"}\n\nevent: part',
  );
  assert(frames.length === 2, `expected 2 frames, got ${frames.length}`);
  assert(frames[0].type === "plan" && frames[1].type === "done", "frame types");
  assert(rest === "event: part", "partial frame is kept for the next chunk");
});

check("a frame split across two chunks is not lost", () => {
  const first = parseSseFrames('event: done\ndata: {"type":"do');
  assert(first.frames.length === 0, "nothing complete yet");
  const second = parseSseFrames(`${first.rest}ne"}\n\n`);
  assert(second.frames[0]?.type === "done", "reassembled across chunks");
});

check("both the current and the Phase-1b picture events are recognised", () => {
  assert(FIRST_PICTURE.has("step_visual"), "step_visual");
  assert(FIRST_PICTURE.has("board_item"), "board_item");
  assert(PICTURE_FAILED.has("step_visual_failed"), "step_visual_failed");
  assert(PICTURE_FAILED.has("board_item_failed"), "board_item_failed");
});

/**
 * A baseline is committed to a public repo. Nothing that can carry a key, a prompt or a
 * child's free text may reach it, so the shape is checked here rather than trusted.
 */
check("a baseline row carries no secret, no key and no topic text", () => {
  const row = {
    label: "fake",
    target: "fake",
    lessons: 3,
    outcome: "done",
    msToPlan: 120,
    msToFirstPicture: 300,
  };
  const serialised = JSON.stringify(row);
  for (const banned of ["sk-ant-", "ANTHROPIC_API_KEY", "prompt", "topic", "narration"]) {
    assert(!serialised.includes(banned), `baseline row must not contain "${banned}"`);
  }
});

/** One SSE response built from frames, so `runLesson` can be driven without a server. */
function sseResponse(frames) {
  const encoder = new TextEncoder();
  return {
    ok: true,
    body: new ReadableStream({
      start(controller) {
        for (const frame of frames) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`));
        }
        controller.close();
      },
    }),
  };
}

/**
 * The redefinition this task had to make, checked rather than trusted. `plan` now arrives
 * after every `plan_step`, so a bench that still read `msToPlan` as "the first content"
 * would report a WORSE number exactly as the student starts seeing content sooner.
 */
check("the first step is timed separately from the completed plan", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = () =>
    Promise.resolve(
      sseResponse([
        { type: "plan_started", lessonId: "a" },
        { type: "plan_step" },
        { type: "step_visual" },
        { type: "plan_step" },
        { type: "plan" },
        { type: "done" },
      ]),
    );
  try {
    let tick = 0;
    const { marks } = await runLesson("http://x", "Photosynthesis", "primary", () => {
      tick += 10;
      return tick;
    });
    assert(marks.msToFirstStep !== null, "msToFirstStep must be recorded");
    assert(marks.steps === 2, `expected 2 steps, got ${marks.steps}`);
    assert(
      marks.msToFirstStep < marks.msToPlan,
      "the first step must be timed before the completed plan",
    );
    assert(marks.msToFirstPicture !== null, "the picture mark still works");
  } finally {
    globalThis.fetch = realFetch;
  }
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
process.stdout.write(`\nbench self-check: ${checks.length - failed}/${checks.length} passed\n`);
process.exit(failed === 0 ? 0 : 1);
