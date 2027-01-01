import { strings } from "@aipilot/protocol";
import { expect, test } from "@playwright/test";
import {
  classroomUrl,
  enterClass,
  expectStoredStep,
  goToNextStep,
  pauseClass,
  seedStoredPoint,
  storedPoint,
  watchLessonPurchases,
} from "./lesson";

/**
 * Resuming a class in a real browser (K8, task 1.12).
 *
 * `useClassroom.resume.test.ts` names itself "the substitute for an end-to-end reload until 1.0b's
 * Playwright case exists". This is that case. It matters because `2ccd1ce` was a resume defect that
 * 824 unit tests missed and a single reload would have caught.
 *
 * Every assertion here is about the lesson id and the number of lesson purchases, never about what
 * the page says: the fake provider's title is the constant "A placeholder class", so a freshly
 * bought class looks identical to a resumed one on screen.
 */

const TOPIC = "Photosynthesis";

/** A well-formed v4 UUID no lesson will ever have, so the server answers 404. */
const DEAD_LESSON_ID = "11111111-2222-4333-8444-555555555555";

/** The one control only the error slate renders. */
const retryLabel = strings("en").classroom.tryAgain;

test("a reload picks the class back up instead of buying another", async ({ page }) => {
  const purchases = watchLessonPurchases(page);
  await page.goto(classroomUrl(TOPIC));
  await enterClass(page);

  /* Pause first: `next` leaves the phase alone, so a paused class stays paused while advancing, and
     the reading clock must be stopped before any position is read or written. */
  await pauseClass(page);
  await goToNextStep(page);
  await expectStoredStep(page, 1);
  const before = await storedPoint(page);
  expect(purchases.count()).toBe(1);

  purchases.reset();

  /*
   * The waiter is registered BEFORE the reload, not after.
   *
   * On the auto-start branch — the one this load may take, see `enterClass` — the replay request can
   * go out and come back during hydration, before `reload()` even resolves. A waiter registered
   * afterwards would then wait for a response that has already been and gone.
   */
  const replay = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname === `/v1/lessons/${before?.lessonId}` &&
      response.status() === 200,
  );
  await page.reload();
  await enterClass(page);
  await replay;
  await pauseClass(page);

  expect(await storedPoint(page)).toEqual(before);
  expect(purchases.count()).toBe(0);
});

test("a class the server has forgotten buys exactly one new one", async ({ page }) => {
  const purchases = watchLessonPurchases(page);
  await seedStoredPoint(page, {
    lessonId: DEAD_LESSON_ID,
    step: 1,
    topic: TOPIC,
    level: "primary",
  });

  await page.goto(classroomUrl(TOPIC));
  await enterClass(page);

  /* The 404 path end to end: "that class has ended" must buy a class, not show a problem. */
  expect(purchases.count()).toBe(1);
  expect((await storedPoint(page))?.lessonId).not.toBe(DEAD_LESSON_ID);

  /*
   * The retry button, not `role="alert"`.
   *
   * The classroom keeps two EMPTY `role="alert"` live regions on the page at all times — one by the
   * chat composer — so `getByRole('alert')` resolves to 2 on a perfectly healthy class and an
   * assertion on its count tests nothing about errors. The error slate is identifiable by the one
   * control only it renders.
   */
  await expect(page.getByRole("button", { name: retryLabel })).toHaveCount(0);
});

/**
 * Deliberately NOT a regression test for C3 (the defect fixed in `2ccd1ce`).
 *
 * C3 needs the `topic` prop to change while a class is still mounted. `page.goto` is a full
 * navigation, `page.goBack()` between two such documents is not a soft navigation either, and
 * `RoomShell` renders `ClassroomScreen` only while a lesson is selected — so picking a new topic
 * always unmounts the screen. No product path can reproduce C3 in a browser today, and a test that
 * cannot fail for the defect it names is worse than none. C3 stays covered by
 * `useClassStart.test.ts`, which was verified against the reverted fix.
 *
 * What this does assert is the real user path, which is worth its own case.
 */
test("a different topic buys a new class", async ({ page }) => {
  const purchases = watchLessonPurchases(page);
  await page.goto(classroomUrl(TOPIC));
  await enterClass(page);
  const first = await storedPoint(page);

  purchases.reset();
  await page.goto(classroomUrl("Volcanoes"));
  await enterClass(page);

  expect(purchases.count()).toBe(1);
  expect((await storedPoint(page))?.lessonId).not.toBe(first?.lessonId);
  expect((await storedPoint(page))?.topic).toBe("Volcanoes");
});
