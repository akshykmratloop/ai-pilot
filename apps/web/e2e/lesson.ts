import { type LangCode, strings } from "@aipilot/protocol";
import { expect, test, type Page } from "@playwright/test";

/**
 * The three things every browser case needs, and the probe finding that forced each one.
 *
 * These are not conveniences. Each exists because doing the obvious thing instead produced a test
 * that passed while measuring nothing — four of five spike probes were wrong, each for one of the
 * reasons recorded here.
 */

/**
 * Every helper takes the language the screen is currently in, defaulting to English.
 *
 * Not a convenience either: a class can CHANGE language while it runs, and `onLanguageChange` calls
 * `setUiLang`, so the whole interface flips. Every helper used after a switch must therefore be
 * passed the NEW language — getting that wrong produces a locator timeout that reads exactly like a
 * product bug. The default keeps the English specs unchanged at their call sites.
 */
const copyFor = (lang: LangCode) => strings(lang).classroom;

export const classroomUrl = (topic: string, level = "primary", lang: LangCode = "en"): string =>
  `/classroom?topic=${encodeURIComponent(topic)}&level=${level}&lang=${lang}`;

/**
 * Every `POST /v1/lessons` — the request that costs money, and therefore the assertion.
 *
 * The path is matched exactly: `/v1/lessons/:id/questions`, `/language`, `/restyle` and `/repair`
 * are POSTs to the same prefix, so a `startsWith` would count a follow-up question as buying a class.
 */
export interface PurchaseLog {
  count: () => number;
  reset: () => void;
}

export function watchLessonPurchases(page: Page): PurchaseLog {
  let seen = 0;
  page.on("request", (request) => {
    if (request.method() !== "POST") return;
    if (new URL(request.url()).pathname === "/v1/lessons") seen += 1;
  });
  return {
    count: () => seen,
    reset: () => {
      seen = 0;
    },
  };
}

/**
 * Every `POST /v1/lessons/:id/language` — the request a switch is supposed to make.
 *
 * A regex, because the lesson id is in the path, and anchored for the same reason
 * `watchLessonPurchases` matches exactly: `/restyle`, `/repair` and `/questions` share the prefix.
 * Counting matters in both directions — a switch that fires twice is a double re-plan, and one that
 * fires zero times means the control did nothing.
 */
export function watchLanguageSwitches(page: Page): PurchaseLog {
  let seen = 0;
  page.on("request", (request) => {
    if (request.method() !== "POST") return;
    if (/^\/v1\/lessons\/[^/]+\/language$/.test(new URL(request.url()).pathname)) seen += 1;
  });
  return {
    count: () => seen,
    reset: () => {
      seen = 0;
    },
  };
}

/**
 * The gesture gate, which appears **or does not** — and that is a race, not a setting.
 *
 * `ClassroomScreen` decides it once in a mount effect, from `navigator.userActivation.hasBeenActive`.
 * Under automation Chromium marks activation true very early, but not reliably before React's effect
 * runs. Six fresh contexts against the same servers gave: Start visible 1, class already started 1,
 * page still mounting 4 — with the flag reading `true` in all six when sampled afterwards.
 *
 * An earlier "8 of 8 loads show Start" in this task's spike was a sample of the same race taken at a
 * different moment, and was wrong to record as a measurement. No spec may assume either branch.
 *
 * The label is matched as a SUBSTRING, never exactly: `{ name: 'Start class', exact: true }` times
 * out, because the accessible name carries more than the label. Taking it from the dictionary rather
 * than hardcoding `/start class/i` is what lets a Hindi class start at all — its slate reads
 * "कक्षा शुरू करो", which no English pattern matches.
 */
const startButton = (page: Page, lang: LangCode) =>
  page.getByRole("button", { name: copyFor(lang).startClass });

/**
 * The earliest honest signal that a class is real.
 *
 * NOT the `<h1>`: `ClassroomScreen` renders `lesson?.title ?? topic`, so a heading exists from the
 * first paint and waiting on it returns before the lesson request has even gone out. Two probes drew
 * false conclusions from exactly that. `StepRail` renders a skeleton plus an sr-only `role="status"`
 * while it has no steps, and `<button>` step items only once steps exist.
 */
const firstStep = (page: Page, lang: LangCode) =>
  page
    .getByRole("navigation", { name: copyFor(lang).stepRailLabel })
    .getByRole("button")
    .first();

/**
 * Get into the class down whichever branch this load took.
 *
 * Waits for the first of the two to appear, presses Start only if that is what arrived, and then
 * waits for the class either way. Asserting the slate instead would be asserting the losing side of
 * the race above — a test that fails for a reason that has nothing to do with its subject.
 *
 * The branch is recorded as an annotation rather than printed, so a run's report says which paths it
 * actually covered. Both branches are pinned deterministically by unit tests
 * (`ClassroomScreen.effect.test.tsx`, `useClassStart.test.ts`); what no unit test can do is the
 * reload, which is why this file exists.
 *
 * After a mid-class switch, pass the NEW language: the slate, the rail and the transport are all
 * re-rendered from the new dictionary.
 */
export async function enterClass(page: Page, lang: LangCode = "en"): Promise<void> {
  const start = startButton(page, lang);
  const started = firstStep(page, lang);
  await expect(start.or(started)).toBeVisible();

  const gated = await start.isVisible();
  test.info().annotations.push({ type: "gate", description: gated ? "start-slate" : "auto-start" });
  if (gated) await start.click();

  await started.waitFor();
}

/**
 * Stop the clock before reading anything about position.
 *
 * Headless Chromium has no speech voices, so `voiceMissing` flips, the narrator takes its reading
 * path and the player advances steps on a timer of its own. Any step assertion taken while that runs
 * is a race, and with `retries: 0` a race is a red build.
 *
 * The label only exists while the class is playing, so this also waits for `teaching` to begin.
 */
export async function pauseClass(page: Page, lang: LangCode = "en"): Promise<void> {
  await page.getByRole("button", { name: copyFor(lang).pause }).click();
}

export async function goToNextStep(page: Page, lang: LangCode = "en"): Promise<void> {
  await page.getByRole("button", { name: copyFor(lang).nextStep }).click();
}

/**
 * What the tab remembers, read from the one key `resume.ts` owns.
 *
 * Identity comes from here and never from the heading: the fake provider's title is a constant, so
 * "the same heading is shown" is satisfied by a freshly bought class.
 */
export interface StoredPoint {
  lessonId: string;
  step: number;
  topic: string;
  level: string;
}

export async function storedPoint(page: Page): Promise<StoredPoint | null> {
  const raw = await page.evaluate(() => window.sessionStorage.getItem("aria.lesson"));
  return raw === null ? null : (JSON.parse(raw) as StoredPoint);
}

/** Poll rather than sample, for the same reason `pauseClass` exists. */
export async function expectStoredStep(page: Page, step: number): Promise<void> {
  await expect.poll(async () => (await storedPoint(page))?.step).toBe(step);
}

/**
 * Seed a class into the tab before the app's first script runs.
 *
 * Guarded to the top frame: `addInitScript` runs in EVERY frame, including the board's
 * `sandbox="allow-scripts"` srcdoc iframe, whose opaque origin makes `sessionStorage` throw. An
 * unguarded seed would pollute the console for every later case that asserts on console errors.
 */
export async function seedStoredPoint(page: Page, point: StoredPoint): Promise<void> {
  await page.addInitScript((seed) => {
    if (window.top !== window) return;
    try {
      window.sessionStorage.setItem("aria.lesson", JSON.stringify(seed));
    } catch {
      /* A tab that cannot remember a class must still be able to run one. */
    }
  }, point);
}
