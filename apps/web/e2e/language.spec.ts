import { LANGUAGES, type LangCode, strings } from "@aipilot/protocol";
import { expect, test, type Page } from "@playwright/test";
import {
  classroomUrl,
  enterClass,
  goToNextStep,
  pauseClass,
  watchLanguageSwitches,
  watchLessonPurchases,
} from "./lesson";

/**
 * V13 — switching the class language mid-lesson, in a real browser, both directions.
 *
 * The L1/L2 half is already covered four times over (`replanFrom.test.ts`,
 * `lessons-language.test.ts`, `reducer.language.test.ts`, `LanguageSwitch.test.tsx`). What none of
 * them can show is the whole path at once: a running class, a control pressed, a server re-plan, and
 * a screen that ends up part in one language and part in the other — which is what requirement C4
 * actually asks for.
 *
 * **This spec could not be written until the fake teacher answered in the language it was asked in.**
 * Before that, `cannedText` branched on request tier alone and returned byte-identical English
 * whatever was asked for, so "the lesson switched" was unwritable and "the steps already taught were
 * left alone" passed because both sides were the same bytes. A test that passes for the wrong reason
 * is worse than no test.
 *
 * **Assertions are about SCRIPT, not about exact strings.** The replacement text comes from the
 * API's fake fixtures, and a web spec that hardcoded them would break every time a placeholder was
 * reworded while proving nothing extra. What C2 and C4 require is that the new steps are in the new
 * language and the old ones are not, which is exactly what script tells us.
 */

const DEVANAGARI = /\p{Script=Devanagari}/u;
const LATIN = /\p{Script=Latin}/u;

const scriptOf = (lang: LangCode): RegExp => (lang === "hi" ? DEVANAGARI : LATIN);

const heading = (page: Page) => page.getByRole("heading", { level: 1 });

const stepButtons = (page: Page, lang: LangCode) =>
  page.getByRole("navigation", { name: strings(lang).classroom.stepRailLabel }).getByRole("button");

const languageGroup = (page: Page, lang: LangCode) =>
  page.getByRole("group", { name: strings(lang).classroom.languageSwitchLabel });

/**
 * Press the other language and wait for the control itself to agree it happened.
 *
 * **The group is re-located afterwards, under the NEW language's label, and that is not fussiness.**
 * `onLanguageChange` calls `setUiLang`, so the group's own `aria-label` is re-rendered from the new
 * dictionary the moment the switch lands. A locator built from the old label — which is what the
 * first version of this helper did — matches nothing afterwards, and the failure reads "element not
 * found" on a button that is plainly on screen. The button's own name is the native language name,
 * which is the one string in here that does not change with the interface language.
 */
async function switchTo(page: Page, from: LangCode, to: LangCode): Promise<void> {
  const name = LANGUAGES[to].nativeName;
  await languageGroup(page, from).getByRole("button", { name }).click();
  // `aria-pressed` flips only once the reducer has taken the server's answer, so this is the
  // earliest honest "the switch happened" signal. Waiting on text instead would race the re-plan.
  await expect(languageGroup(page, to).getByRole("button", { name })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
}

const DIRECTIONS = [
  { from: "en", to: "hi" },
  { from: "hi", to: "en" },
] as const;

for (const { from, to } of DIRECTIONS) {
  test(`a class switched from ${from} to ${to} re-plans without buying another`, async ({
    page,
  }) => {
    const purchases = watchLessonPurchases(page);
    const switches = watchLanguageSwitches(page);

    await page.goto(classroomUrl("Photosynthesis", "primary", from));
    await enterClass(page, from);
    await pauseClass(page, from);

    // Step 2, so there are taught steps BELOW the join for the chip to mark. The client sends
    // `fromStepIndex: currentStep`, and with the fake's three-step plan exactly one step is rewritten.
    await goToNextStep(page, from);
    await goToNextStep(page, from);

    const taughtTitles = await stepButtons(page, from).allInnerTexts();
    expect(taughtTitles.length).toBeGreaterThanOrEqual(3);

    const boughtBeforeSwitch = purchases.count();
    await switchTo(page, from, to);

    // The header is written from the re-planned header, so it is the first thing to flip. Asserted
    // rather than the caption, which only advances while narration runs and the class is paused.
    await expect(heading(page)).toHaveText(scriptOf(to));

    /*
     * The two halves of the rail, which is the whole point of the requirement: steps already taught
     * keep their original words and are marked as taught in the previous language, while the step
     * at the join and after it are in the new one.
     */
    const rail = stepButtons(page, to);
    await expect(rail.nth(0)).toHaveText(scriptOf(from));
    await expect(rail.nth(1)).toHaveText(scriptOf(from));
    await expect(rail.nth(2)).toHaveText(scriptOf(to));

    const chip = strings(to).classroom.stepTaughtIn(LANGUAGES[from].nativeName);
    await expect(rail.nth(0)).toContainText(chip);
    await expect(rail.nth(1)).toContainText(chip);

    // The money assertion, and the reason this spec watches requests at all: a switch RE-PLANS an
    // existing class. A second `POST /v1/lessons` would mean the student silently paid for a new one.
    expect(switches.count()).toBe(1);
    expect(purchases.count()).toBe(boughtBeforeSwitch);
  });
}
