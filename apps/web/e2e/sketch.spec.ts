import { expect, test } from "@playwright/test";
import { BOARD, countMarks, drawnFrame } from "./board";

/**
 * The sketch renderer in a real browser (task 1.8a, slice 2c).
 *
 * Its own file rather than a third describe in `board.spec.ts`, which is at the 200-line cap and is
 * about the frame — `var()` resolving, the bundle being served, one document for the life of a
 * class. This is about what the frame PAINTS.
 *
 * Reached through `/board-lab` for the reason `board.spec.ts` gives: the lab lets a test choose the
 * preset, the language and the exact scene, and no product route can. What the lab cannot prove is
 * that the server produces a scene at all, which is `scene.spec.ts`'s only job.
 */

test.describe("the sketch renderer draws what R2 cannot", () => {
  /**
   * The one claim no unit test can make: that RS's geometry is what a browser actually paints.
   *
   * An earlier draft asserted "a `<path>` with curve commands", which was vacuous — the default
   * fixture's `ico leaf` is already exactly that (`stencils.ts:72`). What distinguishes a sketched
   * board is the ABSENCE of R2's primitives, so every row below is a pair: the flat control first,
   * then the same scene in `doodle`, read from the same frame.
   *
   * **The board is paused BEFORE the preset is selected, and that is load-bearing rather than
   * tidy.** `doodle`'s enter verb is `pop`, and `verbs.ts:53-56` writes `transform` on every mark of
   * every node that has a centre — which `circ`, `box` and `arr` all do — so within one animation
   * frame all seven sketched paths would carry the attribute and `plainPaths` would read 0 for the
   * rest of the test. `startClock` reads `bb-paused` at construction (`tween/driver.ts:80`), so a
   * board rendered while paused never runs its enters. The `path` TOTAL is the clock-independent
   * half of the same check, which is why both ship: one of them holds whatever the clock did.
   *
   * The numbers are not invented here either. `render.scenes.test.ts:61-72` pins this fixture's
   * flat side and `render.sketch.test.ts` pins the sketched side at exactly these counts — the
   * pairing slice 3 learned to build after shipping two blank boards.
   */
  test("draws the plants scene by hand, leaving none of R2's primitives behind", async ({
    page,
  }) => {
    await page.goto("/board-lab");
    const frame = await drawnFrame(page);

    expect(await countMarks(frame)).toMatchObject({
      preset: "flat_vector",
      ellipse: 2,
      rect: 1,
      line: 4,
      path: 2,
      plainPaths: 0,
      polygon: 4,
    });

    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Resume" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByLabel("Preset").selectOption("doodle");
    // Polled on `--preset`, the property `makeRoot` writes, so the read happens after the NEW root
    // replaced the old one rather than racing it. It is also the only browser check that this
    // property — which `restyle()` reads to decide variables-versus-rerender — survives into a real
    // computed style at all.
    await expect.poll(async () => (await countMarks(frame))?.preset).toBe("doodle");

    expect(await countMarks(frame)).toMatchObject({
      preset: "doodle",
      ellipse: 0,
      rect: 0,
      line: 0,
      // 2 stencils, which D4 leaves alone, plus the 7 shapes RS redrew.
      path: 9,
      plainPaths: 7,
      curved: 7,
      variableStroked: 7,
      // The arrowheads: 2.5 units of filled triangle, and the one deliberately filled element on
      // the board, so D4 excludes them too.
      polygon: 4,
    });
  });

  /**
   * The calibration screenshots, and the only honest way to pick the three geometry numbers.
   *
   * `presets/sketch.ts` says outright that its `roughness`, `bowing` and `maxOffsetUnits` are
   * provisional and that no screenshot of this renderer existed when they were written.
   * `presets/sketch.test.ts` bounds them; nothing can JUDGE them except looking. Taken here rather
   * than by hand so the evidence is reproducible and moves with the numbers, and written into
   * `docs/reviews/` rather than `test-results/` so owner review 1.21 has something durable to read.
   *
   * It earned its place immediately: the first set showed §3.1's leaf as a solid cream egg, which
   * turned out to be a K4 defect four slices old — a stencil's `scale(40)` multiplying its stroke
   * width (`svg.ts`'s `unscaleStroke`). No unit test could have seen it; every one of them asserted
   * the attribute, which was right the whole time.
   */
  test("saves a calibration screenshot of each sketch preset", async ({ page }) => {
    await page.goto("/board-lab");
    const frame = await drawnFrame(page);
    await page.getByRole("button", { name: "Pause" }).click();

    // `flat_vector` is in the list as the CONTROL. Three hand-drawn boards side by side show which
    // is roughest; only the flat one shows how much of the character is rough's and how much was
    // already in the scene — which is the question "are these numbers right?" actually asks.
    for (const preset of ["flat_vector", "hand_drawn_sketch", "doodle", "whiteboard"]) {
      await page.getByLabel("Preset").selectOption(preset);
      await expect.poll(async () => (await countMarks(frame))?.preset).toBe(preset);
      // Repo-relative, not app-relative: Playwright's cwd is `apps/web`, and a bare `docs/…` here
      // quietly creates a SECOND documentation tree beside the real one at the repo root.
      await page.locator(BOARD).screenshot({
        path: `../../docs/reviews/slice-2c-sketch/${preset}.png`,
      });
    }
  });
});
