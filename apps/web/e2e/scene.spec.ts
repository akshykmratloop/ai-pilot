import { expect, test, type Page } from "@playwright/test";
import { classroomUrl, enterClass, goToNextStep, pauseClass } from "./lesson";

/**
 * The scene producer, end to end, in a real classroom (task 1.8a, slice 4).
 *
 * `board.spec.ts` reaches scenes through `/board-lab`, because the API the rest of the suite runs
 * against emits `format: "html"` — so on the product route no scene was ever drawn and the producer
 * was the one link in the chain no browser test touched. That is the gap this file closes: the
 * server picks the producer, the model writes SceneScript, `sceneLint` reconciles it, the protocol
 * carries it, the bridge posts it and the engine draws it, all in one pass.
 *
 * It is the only spec that talks to the scene API, and it does so by rewriting the PORT on each
 * request. `NEXT_PUBLIC_API_URL` is inlined at build time, so pointing the app at another API would
 * otherwise mean a second `next build` — minutes per run — for one spec. The rewrite is asserted
 * below rather than assumed: if it silently stopped applying, every case here would quietly go back
 * to measuring the HTML path, which is the vacuous-pass shape this suite keeps finding.
 */

const TOPIC = "Photosynthesis";

/** The selector the engine puts on every scene root (`render.ts`'s `makeRoot`). */
const SCENE_ROOT = "svg.board-scene";

/** Scoped to the persistent board: `Blackboard` writes `data-board-loads` on its iframe too. */
const BOARD = '[data-testid="persistent-board"] iframe';

/** What the fake provider labels its picture with, on both producers (`cannedLesson.ts`). */
const FIXTURE_LABEL = "placeholder";

const HTML_API = "localhost:4100";
const SCENE_API = "localhost:4101";

interface Rerouted {
  /** How many API requests were sent to the scene port. Zero means the rewrite stopped working. */
  count: () => number;
}

/**
 * Sends every API call to the scene server instead.
 *
 * `route.continue({ url })` rather than `route.fulfill`: continuing hands the request back to the
 * browser, so the lesson's SSE response still streams natively. Fulfilling would buffer it, and a
 * buffered SSE body turns a streaming test into a test of nothing.
 */
async function useSceneApi(page: Page): Promise<Rerouted> {
  let sent = 0;
  await page.route(`http://${HTML_API}/**`, async (route) => {
    sent += 1;
    await route.continue({ url: route.request().url().replace(HTML_API, SCENE_API) });
  });
  return { count: () => sent };
}

async function sceneBoard(page: Page) {
  const board = page.frameLocator(BOARD).locator(SCENE_ROOT);
  await expect(board).toBeAttached();
  return board;
}

test.describe("the scene producer in the classroom", () => {
  test("draws a scene the engine rendered, not an HTML picture", async ({ page }) => {
    const rerouted = await useSceneApi(page);
    await page.goto(classroomUrl(TOPIC));
    await enterClass(page);
    await pauseClass(page);

    // The rewrite is working, so everything below is about the scene path and not about :4100.
    expect(rerouted.count()).toBeGreaterThan(0);

    const root = await sceneBoard(page);
    // The engine drew the fake's scene: its caption is on the board, in SVG the engine built.
    await expect(root.locator("text", { hasText: FIXTURE_LABEL })).toBeAttached();
    /* The fixture's two shapes. `circ` becomes an `<ellipse>` with rx === ry, not a `<circle>`
       (`geometry.ts:69-70`), so asserting `circle` here found nothing while the board was drawn
       correctly — the shape the renderer emits is not the shape the grammar names. */
    await expect(root.locator("ellipse")).toBeAttached();
    await expect(root.locator("rect")).toBeAttached();

    /* The HTML board is the one thing that must NOT be here. `Blackboard` mounts a per-visual
       iframe for an html body, so its absence is the positive proof that the server chose the other
       producer — an assertion on the scene root alone would also pass if both had rendered. */
    await expect(page.locator('[data-testid="persistent-board"]')).toBeVisible();
    await expect(page.locator("iframe[data-board-loads]")).toHaveCount(1);
  });

  /**
   * The same frame, across a step change, on the scene path.
   *
   * `board.spec.ts` proves this for the HTML path and through the lab. Here the scene arrives as a
   * MESSAGE on the existing port, which is the whole point of slice 3's persistent frame: a step
   * change must cost a `render` message, never a document. `data-board-loads` counts documents.
   */
  test("keeps one document across a step change", async ({ page }) => {
    await useSceneApi(page);
    await page.goto(classroomUrl(TOPIC));
    await enterClass(page);
    await pauseClass(page);
    await sceneBoard(page);

    const iframe = page.locator(BOARD);
    const before = await iframe.evaluate((node) => {
      const win = (node as HTMLIFrameElement).contentWindow;
      return win === null ? null : node.getAttribute("data-board-loads");
    });
    expect(before).toBe("1");

    await goToNextStep(page);
    await sceneBoard(page);
    await expect(iframe).toHaveAttribute("data-board-loads", "1");
  });

  /**
   * The board actually moves, which no unit test in this repo can tell you.
   *
   * The whole tween core — the clock, the twelve verbs, the node map — is proved in jsdom, which has
   * **no `requestAnimationFrame` and no layout**. So every one of its cases can pass while nothing
   * has ever drawn a moving frame, and slice 3 found two silent blank boards that 1,502 unit tests
   * could not see. This is the case that closes that gap: a real Chromium, a real rAF, a real
   * attribute changing between two samples.
   *
   * The class is NOT paused here, unlike every case above — a paused board is exactly the board that
   * does not move, and the clock reads `bb-paused` off `<html>` when it starts.
   */
  test("animates a verb in a real animation frame", async ({ page }) => {
    await useSceneApi(page);
    await page.goto(classroomUrl(TOPIC));
    await enterClass(page);

    const root = await sceneBoard(page);
    // The fixture's `pulse core ~2 loop`: an uncued verb, so it runs from the first frame.
    const pulsed = root.locator("ellipse");
    await expect(pulsed).toBeAttached();

    // A transform at all is the proof that a frame ran: `render()` writes none on a bare `circ`.
    await expect
      .poll(async () => (await pulsed.getAttribute("transform")) !== null, {
        message: "the clock never wrote a transform, so no animation frame reached the board",
      })
      .toBe(true);

    // And it keeps changing, so this is a loop rather than one write. Polled rather than sampled
    // twice: two samples can land on the same phase of a 2 s cycle and pass for the wrong reason.
    const first = await pulsed.getAttribute("transform");
    await expect
      .poll(async () => (await pulsed.getAttribute("transform")) !== first, {
        message: `the transform stayed at ${first}, so the loop stopped after one frame`,
      })
      .toBe(true);
  });

  /**
   * The sentence cue, from the caption track to the board, in one pass.
   *
   * The fixture cues `hi frame` at sentence 1, so this exercises `useCaptionTrack` ->
   * `cueSentenceFor` -> `PersistentBoard` -> the port -> `validate.ts` -> the clock, none of which
   * any single unit test spans. `hi` writes `stroke-width` as a `calc()` over the preset variable —
   * never a literal — so the assertion is on that expression, which is also what keeps a later
   * `S <preset>` restyle able to move this node's weight.
   */
  test("fires a cued verb when narration reaches that sentence", async ({ page }) => {
    await useSceneApi(page);
    await page.goto(classroomUrl(TOPIC));
    await enterClass(page);

    const root = await sceneBoard(page);
    const cued = root.locator("rect");
    await expect(cued).toBeAttached();

    await expect
      .poll(async () => await cued.getAttribute("stroke-width"), {
        message: "sentence 1 never reached the board, so the cue channel is broken somewhere",
        timeout: 30_000,
      })
      .toContain("calc(");
  });

  /**
   * A Hindi class, because C2/C3 are the requirements a scene can break in a way HTML cannot: the
   * label travels as TEXT through the bridge and reaches the board through `textContent`, so a
   * mangled conjunct or a lost matra would show up here and nowhere in the unit suite.
   */
  test("draws Devanagari labels from the scene text", async ({ page }) => {
    await useSceneApi(page);
    await page.goto(classroomUrl("प्रकाश संश्लेषण", "primary", "hi"));
    await enterClass(page, "hi");
    await pauseClass(page, "hi");

    const root = await sceneBoard(page);
    // The Hindi fixture's own label (`cannedLesson.ts`'s `svgLabel` for `hi`).
    const label = root.locator("text", { hasText: "नमूना" });
    await expect(label).toBeAttached();
    // Not tofu, and not split: one text node carrying the whole string.
    await expect(label).toHaveText("नमूना");
  });
});
