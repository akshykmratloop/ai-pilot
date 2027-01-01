import { strings } from "@aipilot/protocol";
import { expect, test, type Page } from "@playwright/test";
import { classroomUrl, enterClass, pauseClass } from "./lesson";

/**
 * V3's second half: 2D interaction holds 60 fps (requirement B6, "very smooth and fast").
 *
 * The budget is the plan's own — **≤ 1 long animation frame per 10 s** — and it was measured before
 * it was asserted, per Part 4's rule that no target is published ahead of its measurement. A probe
 * on this browser recorded 0 long frames across 124 rail clicks in 10,344 ms, so this asserts a
 * number the product already meets rather than one chosen to fit.
 *
 * **The hard part of this test is not measuring. It is proving that it measured at all**, because a
 * silent observer and a perfectly smooth app produce the same number: zero. Four things stop a
 * false pass, and none of them is optional.
 *
 * 1. **The instrument proves itself inside every run.** The spec blocks the main thread for
 *    `BLOCK_MS` and asserts it caught the resulting frame. A runner that does not emit
 *    `long-animation-frame` — CI installs `chromium-headless-shell`, where emission is unverified —
 *    then fails loudly instead of scoring a flawless zero.
 * 2. **Entries are drained, and drained last.** `PerformanceObserver` queues an entry only when its
 *    frame ENDS and delivers it in a separate task, so the frame caused by the final click can
 *    still be in flight when the list is read — exactly the frame most likely to be slow. The read
 *    therefore waits two animation frames and then takes `t1`, drains and filters **in one
 *    synchronous block**. Draining before the waits would reopen the same gap.
 * 3. **The window is bounded by timestamps, not by clearing the list.** Clearing looks equivalent
 *    and is not: the self-check's own entries can be delivered after the clear, land inside the
 *    window and consume the entire budget of one. Every entry available at read time has already
 *    ended, so `startTime` alone is a sufficient bound — an end-bound would exclude nothing that is
 *    visible, and the only frame it could exclude is the one this spec's own read is running in.
 * 4. **The class is anchored so it cannot move by itself.** See `anchor()`.
 *
 * **Stated scope limit.** These entries describe the top document's main thread. Chromium
 * process-isolates sandboxed frames, so the board's own drawing may sit outside this measurement.
 * What is measured is the chrome, the rail, the transport and the parent-side iframe remount, which
 * is what "2D interaction" means in the product today. Whether B6 is meant to include the board's
 * own frame is the owner's reading to give, and it is on the 1.19 agenda as A8.
 */

const BUDGET = 1;
const WINDOW_MS = 10_000;
const BLOCK_MS = 250;
const STEPS = 3;

const copy = strings("en").classroom;

interface Entry {
  startTime: number;
  duration: number;
}

interface LoafStore {
  entries: Entry[];
  drain: () => void;
}

type Windowed = Window & { __loaf?: LoafStore };

/**
 * The observer, in the SPEC rather than the product: the page under test gains no instrumentation
 * of its own, which is the whole point of measuring from out here.
 *
 * Guarded to the top frame because `addInitScript` runs in every frame including the board's
 * `sandbox="allow-scripts"` srcdoc iframe, whose opaque origin makes this throw — the same reason
 * `seedStoredPoint` carries the same guard.
 */
async function observeLongFrames(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const store: LoafStore = { entries: [], drain: () => undefined };
    (window as Windowed).__loaf = store;
    const record = (entries: PerformanceEntryList): void => {
      for (const entry of entries) {
        store.entries.push({ startTime: entry.startTime, duration: entry.duration });
      }
    };
    const observer = new PerformanceObserver((list) => record(list.getEntries()));
    observer.observe({ type: "long-animation-frame", buffered: true });
    store.drain = () => record(observer.takeRecords());
  });
}

/** Block the main thread, then prove the observer saw it. */
async function selfCheck(page: Page): Promise<number> {
  return page.evaluate(async (blockMs) => {
    const store = (window as Windowed).__loaf;
    if (!store) throw new Error("the long-frame observer never installed");
    const until = performance.now() + blockMs;
    while (performance.now() < until) void Math.sqrt(Math.random());
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await raf();
    await raf();
    store.drain();
    return store.entries.length;
  }, BLOCK_MS);
}

/** Open the window: settle, then take `t0`. The filter, not a clear, is the boundary here. */
async function openWindow(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await raf();
    await raf();
    return performance.now();
  });
}

/**
 * Close the window and count. Order is load-bearing: settle, THEN `t1`, drain and filter together,
 * so the last click's frame is delivered rather than dropped.
 */
async function closeWindow(page: Page, from: number): Promise<Entry[]> {
  return page.evaluate(async (t0) => {
    const store = (window as Windowed).__loaf;
    if (!store) throw new Error("the long-frame observer never installed");
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await raf();
    await raf();
    const t1 = performance.now();
    store.drain();
    return store.entries.filter((entry) => entry.startTime >= t0 && entry.startTime < t1);
  }, from);
}

const rail = (page: Page) =>
  page.getByRole("navigation", { name: copy.stepRailLabel }).getByRole("button");

/**
 * Pin the class in place before measuring anything.
 *
 * Pausing alone is not enough, and each of these exists because the reducer says so:
 * - the plan must be COMPLETE first. `enterClass` waits only for the first rail button, and a
 *   `next` taken while the plan is still streaming sets `pendingAdvance`, after which an arriving
 *   `plan_step` moves the step with no phase check at all — a step change no click caused.
 * - the class must start at step 0. `next` on the LAST step sets the phase to "finished", and the
 *   `previous` after it flips that back to "teaching", at which point the reading clock advances
 *   steps on its own inside the measurement.
 * - `goto` is the safe way to get there: unlike `previous`, it leaves a paused phase paused.
 */
async function anchor(page: Page): Promise<void> {
  await expect(rail(page)).toHaveCount(STEPS);
  await rail(page).nth(0).click();
  await expect(rail(page).nth(0)).toHaveAttribute("aria-current", "step");
}

test("2D interaction stays inside its long-frame budget", async ({ page }) => {
  // The class start, the self-check and a 10 s window do not fit the 30 s default.
  test.setTimeout(90_000);

  expect(
    await page.evaluate(() => [...(PerformanceObserver.supportedEntryTypes ?? [])]),
    "this browser cannot report long animation frames, so the budget is unmeasurable here",
  ).toContain("long-animation-frame");

  await observeLongFrames(page);
  await page.goto(classroomUrl("Photosynthesis", "primary", "en"));
  await enterClass(page, "en");
  await pauseClass(page, "en");
  await anchor(page);

  expect(
    await selfCheck(page),
    `a deliberate ${BLOCK_MS} ms block produced no long frame, so a count of zero below would mean nothing`,
  ).toBeGreaterThan(0);

  const t0 = await openWindow(page);

  /*
   * The rail and the step buttons only — NEVER the transport toggle. Once the class is paused that
   * button reads "play", and pressing it dispatches `resume`, which restarts the reading clock in
   * the middle of the measurement. `aria-current` is asserted after every click so a press that
   * changed nothing cannot be counted as interaction.
   */
  const next = page.getByRole("button", { name: copy.nextStep });
  const previous = page.getByRole("button", { name: copy.previousStep });
  const walk = [
    { button: next, expect: 1 },
    { button: next, expect: 2 },
    { button: previous, expect: 1 },
    { button: previous, expect: 0 },
  ];

  let transitions = 0;
  const started = Date.now();
  while (Date.now() - started < WINDOW_MS) {
    for (const leg of walk) {
      await leg.button.click();
      await expect(rail(page).nth(leg.expect)).toHaveAttribute("aria-current", "step");
      transitions += 1;
    }
  }

  const long = await closeWindow(page, t0);

  // Proof the narrator never ran: the class is still paused, so every step change above was a click.
  await expect(page.getByText(copy.phasePaused, { exact: true })).toBeVisible();
  expect(transitions, "the window clicked nothing, so it measured nothing").toBeGreaterThan(0);

  const durations = long.map((entry) => Math.round(entry.duration));
  expect(
    durations.length,
    `long frames ${JSON.stringify(durations)} ms across ${transitions} step changes in ${WINDOW_MS} ms`,
  ).toBeLessThanOrEqual(BUDGET);
});
