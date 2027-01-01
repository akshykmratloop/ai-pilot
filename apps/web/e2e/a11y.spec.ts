import { strings } from "@aipilot/protocol";
import { expect, test } from "@playwright/test";
import { CONTRAST_INCOMPLETE_EXCEPTIONS, expectAccessible, injectAxe } from "./axe";
import { classroomUrl, enterClass, pauseClass } from "./lesson";

/**
 * V12's colour-contrast debt, discharged (`scripts/traceability/matrix.mjs`: task 1.0b owes "axe
 * with color-contrast ENABLED; jsdom resolves no colour, so the unit run reports incomplete").
 *
 * Two surfaces, because these are the two that exist today and jsdom cannot colour either:
 * the launcher, and the classroom in its teaching state. Each in both themes, each at the three
 * widths `docs/manual-checks/phase1.md` books — 375, 768, 1280. Width is not cosmetic here: it
 * changes which elements exist, so a single width would quietly narrow the booked procedure.
 *
 * The board's sandboxed iframe is deliberately out of scope. It is opaque-origin with
 * `sandbox="allow-scripts"`, so axe cannot reach into it, and its six chalk colours are already
 * proven as arithmetic in `tokens.contrast.test.ts`.
 *
 * Theme comes from `emulateMedia`, not from seeding storage: `components/ui/theme.ts` treats
 * "system" as no `data-theme` attribute at all and `app/tokens.css` then follows
 * `prefers-color-scheme`, so emulating the scheme exercises the default path every visitor gets,
 * needs no storage, and cannot leak into the board frame.
 */

const WIDTHS = [375, 768, 1280] as const;
const VIEWPORT_HEIGHT = 900;
const SCHEMES = ["light", "dark"] as const;

const launcher = strings("en").launcher;

for (const scheme of SCHEMES) {
  test(`the launcher resolves its colours in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await page.getByLabel(launcher.topicLabel).waitFor();
    await injectAxe(page);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      await expectAccessible(page, `launcher · ${scheme} · ${width}px`);
    }
  });

  test(`the classroom resolves its colours while teaching in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(classroomUrl("Photosynthesis"));
    await enterClass(page);
    // Before reading anything, for the reason `pauseClass` documents: with no voices the player
    // advances on a timer, and axe would be measuring a moving page.
    await pauseClass(page);
    await injectAxe(page);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      await expectAccessible(page, `classroom · ${scheme} · ${width}px`);
    }
  });
}

/**
 * Guards the exception list itself, the way `tokens.contrast.test.ts` guards `DECORATIVE_ROLES`.
 *
 * Excluding a node is a decision with a reason, not a way to make the suite green. An entry added
 * without one, or a selector listed twice so that nobody can tell which reason applies, fails here.
 */
test("every contrast exception carries a stated reason", () => {
  for (const { selector, reason } of CONTRAST_INCOMPLETE_EXCEPTIONS) {
    expect(reason.trim().length, `${selector} is excepted without a reason`).toBeGreaterThan(10);
  }

  const selectors = CONTRAST_INCOMPLETE_EXCEPTIONS.map((exception) => exception.selector);
  expect(selectors, "a selector listed twice hides which reason applies").toEqual([
    ...new Set(selectors),
  ]);
});
