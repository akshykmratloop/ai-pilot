import { defineConfig, devices } from "@playwright/test";

/**
 * The L3 layer of plan §6, and its first case is the reload that task 1.12 made real.
 *
 * Every non-obvious setting here was measured against Playwright 1.66.1 rather than assumed, because
 * four of five spike probes were wrong before the fifth was right. The defaults that would have bitten
 * are named beside the line that overrides them.
 */

const WEB_PORT = 3100;
const API_PORT = 4100;
/**
 * A SECOND API, identical but for `VISUAL_FORMAT=scene`.
 *
 * `VISUAL_FORMAT` is server config, deliberately — making it per-request would be a test-only hole
 * in production configuration — so the only way to exercise both producers in one suite is two
 * servers. Not a second WEB server: `NEXT_PUBLIC_API_URL` is inlined at build time, so a second web
 * project would mean a second `next build` (minutes), and `scene.spec.ts` rewrites the port on the
 * request instead.
 */
const SCENE_API_PORT = 4101;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://localhost:${API_PORT}`;
export const SCENE_API_URL = `http://localhost:${SCENE_API_PORT}`;

/**
 * Five minutes, against a default of 60 s (`playwright/lib/runner/index.js`:
 * `this._options.timeout || 60 * 1e3`).
 *
 * The web command is a three-bundle build plus a `next build` that type-checks a program which now
 * includes `e2e/**`. At the default the harness dies with "Timed out waiting 60000ms from
 * config.webServer" before a single test runs.
 */
const BUILD_AND_START_MS = 300_000;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,

  /**
   * No retries, and one worker.
   *
   * A flaky L3 case that passes on the second attempt is a defect report, and this layer exists to
   * catch exactly the faults that only appear sometimes — `2ccd1ce` was invisible to 824 unit tests.
   * `fullyParallel: false` alone is not enough: Playwright still spreads test FILES across workers,
   * and the API's lesson store is process-global, so a second spec file could resume another's class.
   */
  retries: 0,
  workers: 1,
  fullyParallel: false,

  /**
   * Set explicitly because the default is `process.env.CI ? "dot" : "list"`
   * (`playwright/lib/common/index.js`), and neither writes a file — so CI's failure-only artifact
   * upload would have uploaded an empty directory.
   *
   * The JSON report lives inside `test-results/` so it is covered by the ignore rules already there,
   * cannot be committed by accident, is invisible to `prettier --check .`, and travels with the
   * traces in one upload. The traceability gate cannot read it yet; teaching it to is the next
   * sub-step of this task.
   */
  reporter: [
    [process.env.CI ? "dot" : "list"],
    ["html", { open: "never" }],
    ["json", { outputFile: "test-results/playwright-results.json" }],
  ],

  use: {
    ...devices["Desktop Chrome"],
    /**
     * Set by hand. Playwright derives a `baseURL` only when `webServer` is NOT an array, has a
     * `port`, and has no `url` (`common/index.js`) — this config fails all three tests, so a
     * relative `page.goto('/classroom?…')` would throw an invalid-URL error on the first run.
     */
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    video: "off",
  },

  /**
   * **The money guardrail, and the largest decision in this file.**
   *
   * `reuseExistingServer` is false everywhere, and the ports are deliberately NOT the defaults this
   * project uses for development. A developer's API on :4000 answers `/health` with `{status:"ok"}`
   * and nothing else, so nothing in its response says which LLM provider backs it — that is visible
   * only in the server's own environment, which this repo's rules keep out of reach. Attaching to it
   * would have driven four lessons per suite run through a possibly real-keyed provider, billed to
   * the owner, on every local run. `LLM_PROVIDER=fake` below is the second, independent control.
   *
   * A busy port now fails loudly instead, which is the safe failure.
   */
  webServer: [
    {
      /**
       * `start:e2e`, not `start`: the committed `start` script passes `--env-file=.env`, Node fails
       * when that file is missing, and it is gitignored — so the ordinary script cannot run here.
       * `start:e2e` must track `start` minus that flag; nothing enforces it.
       */
      command: "pnpm --filter @aipilot/api start:e2e",
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      stdout: "pipe",
      env: {
        LLM_PROVIDER: "fake",
        PORT: String(API_PORT),
        WEB_ORIGIN: WEB_URL,
        /**
         * Raised from a default of 10. One suite run issues four lesson purchases and the limiter
         * covers `GET /v1/lessons/:id` too, so the default turns a third run inside a minute into a
         * 429 and a blank classroom — which I misread as "no class ever started" during the spike.
         * Raising it tests nothing away: the limiter has its own route tests in `apps/api`.
         */
        LESSON_RATE_LIMIT_PER_MIN: "1000",
        RATE_LIMIT_PER_MIN: "1000",
        /**
         * Raised from a default of 5, for the same reason and with the same trade. The language
         * suite switches twice per run and a rerun inside the minute would 429 — which surfaces as
         * a class that refuses to change language, indistinguishable from the C4 defect the spec
         * exists to detect.
         */
        LANGUAGE_RATE_LIMIT_PER_MIN: "1000",
        LOG_LEVEL: "warn",
      },
    },
    {
      /**
       * The same API with the other producer, so `scene.spec.ts` can drive the board engine
       * end to end while every other spec keeps asserting the path that ships (§3.9 keeps
       * `VISUAL_FORMAT=html` the default until the 1.8a gate passes).
       *
       * `WEB_ORIGIN` is set for the same reason as on the first server and is not optional: the API
       * sets CORS from it, and without it the browser would reject every response from this port
       * with a CORS error that looks exactly like a server that never started.
       */
      command: "pnpm --filter @aipilot/api start:e2e",
      url: `${SCENE_API_URL}/health`,
      reuseExistingServer: false,
      stdout: "pipe",
      env: {
        LLM_PROVIDER: "fake",
        PORT: String(SCENE_API_PORT),
        WEB_ORIGIN: WEB_URL,
        VISUAL_FORMAT: "scene",
        LESSON_RATE_LIMIT_PER_MIN: "1000",
        RATE_LIMIT_PER_MIN: "1000",
        LANGUAGE_RATE_LIMIT_PER_MIN: "1000",
        LOG_LEVEL: "warn",
      },
    },
    {
      /**
       * Built here rather than by a script carrying the variable, because `NEXT_PUBLIC_API_URL` is
       * inlined at BUILD time and there is no `.npmrc` in this repo — pnpm's shell emulator is off,
       * so `NEXT_PUBLIC_API_URL=… next build` inside a package script is handed to `cmd.exe`, which
       * reads the assignment as a command and fails. Playwright's `env` works on every platform.
       *
       * Side effect, stated: this leaves `apps/web/.next` pointing at :4100 until the next ordinary
       * `pnpm build`.
       */
      command: "pnpm build && pnpm start:e2e",
      url: WEB_URL,
      reuseExistingServer: false,
      stdout: "pipe",
      timeout: BUILD_AND_START_MS,
      env: { NEXT_PUBLIC_API_URL: API_URL },
    },
  ],
});
