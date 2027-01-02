import { LANGUAGES, strings } from "@aipilot/protocol";
import { expect, test, type Frame, type Page } from "@playwright/test";
import { fontFloorPx } from "@/visual-runtime/audit";
import { classroomUrl, enterClass, goToNextStep, pauseClass } from "./lesson";

/**
 * The persistent scene frame in a real browser (task 1.8a, slice 3).
 *
 * Two things can only be answered here, and both are open questions rather than regressions:
 *
 * 1. **Does `var()` work in an SVG presentation attribute?** Slice 2's zero-call restyle rewrites two
 *    CSS variables on the SVG root and relies on every stroke width and every sizeless label picking
 *    them up. jsdom resolves no variables at all, so every unit test in this repo would pass with the
 *    mechanism broken. If it does not, the fallback is a `<style>` element inside the root.
 * 2. **Does the frame survive the classroom's phase changes?** React reloads an `<iframe>`'s `srcdoc`
 *    whenever its parent element is re-created, and jsdom cannot see a reload at all.
 *
 * Scenes are reached through `/board-lab`, because the API this spec runs against emits
 * `format: "html"` — the shipped default — so on the product route this spec draws no scene.
 * Identity needs the real classroom, and is asserted there.
 *
 * Slice 4 added a second API on :4101 with `VISUAL_FORMAT=scene`, and `scene.spec.ts` drives the
 * product route against it. The split is deliberate rather than leftover: the lab lets this file
 * choose the preset, the language and the exact scene text, which is what D0's measurements need,
 * and no product route can offer that. What the lab cannot prove is that the SERVER produces a
 * scene at all, which is `scene.spec.ts`'s only job.
 */

const TOPIC = "Photosynthesis";

/** The selector the engine puts on every scene root (`render.ts`'s `makeRoot`). */
const SCENE_ROOT = "svg.board-scene";

/**
 * Scoped to the persistent board, because the classroom has TWO boards.
 *
 * `createBridge` writes `data-board-loads` on whichever iframe it is given, and `Blackboard` uses it
 * too — so on the classroom route an unscoped `iframe[data-board-loads]` resolves to both the HTML
 * picture's frame and this one. The wrapper's test id is the only thing that tells them apart.
 */
const BOARD = '[data-testid="persistent-board"] iframe';

/**
 * The frame's own `Frame` handle, which is what `evaluate` needs.
 *
 * A `FrameLocator` can query across the sandbox's opaque origin but cannot evaluate, and the page
 * itself cannot reach in at all — `contentDocument` is null without `allow-same-origin`, which is
 * the security property slice 3 keeps. Playwright attaches over CDP, so it can do what the page
 * cannot; `contentFrame()` on the element handle is what crosses that boundary.
 */
async function boardFrame(page: Page): Promise<Frame> {
  const iframe = page.locator(BOARD);
  await expect(iframe).toHaveAttribute("data-board-loads", "1");
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw new Error("the persistent board frame never attached");
  return frame;
}

/** The same frame, once it has drawn. */
async function drawnFrame(page: Page): Promise<Frame> {
  await expect(page.frameLocator(BOARD).locator(SCENE_ROOT)).toBeAttached();
  return boardFrame(page);
}

/** Reads the first label and the numbers R4 is computed from, inside the frame. */
function measureLabel(frame: Frame) {
  return frame.evaluate((selector) => {
    const root = document.querySelector<SVGSVGElement>(selector);
    const label = root?.querySelector("text");
    if (!root || !label) return null;
    const matrix = label.getScreenCTM();
    return {
      /* Read AFTER the audit has run (it posts immediately after `rendered`). The reporter passes
         `__bbAudit(0, …)` so the in-frame clamp stays inert; if it did not, this attribute would be
         a literal by now — criterion 10, in the one place it can actually bite. */
      declared: label.getAttribute("font-size"),
      strokeDeclared:
        root.querySelector("circle,rect,ellipse")?.getAttribute("stroke-width") ?? null,
      variablePx: parseFloat(getComputedStyle(root).getPropertyValue("--label-size")),
      computedPx: parseFloat(getComputedStyle(label).fontSize),
      inheritedPx: parseFloat(getComputedStyle(root).fontSize),
      scale: matrix ? matrix.a : 0,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    };
  }, SCENE_ROOT);
}

test.describe("D0 — var() in a presentation attribute", () => {
  test("a label resolves through --label-size and renders above R4's floor", async ({ page }) => {
    await page.goto("/board-lab");
    const measured = await measureLabel(await drawnFrame(page));
    if (!measured) throw new Error("the scene drew no label");

    /*
     * (a) The variable was substituted AND the value was valid.
     *
     * Compared against the variable's own resolved value, never a literal: `--label-size` is
     * `max(preset.labelFontUnits, fontFloorPx / scale)`, so it moves with the viewport. The failure
     * mode is specific — an invalid `font-size` declaration is dropped and the label falls back to
     * the INHERITED size, so that is asserted to be a different number.
     */
    expect(measured.declared).toBe("var(--label-size)");
    expect(measured.strokeDeclared).toBe("var(--stroke-w)");
    expect(measured.variablePx).toBeGreaterThan(0);
    expect(measured.computedPx).toBeCloseTo(measured.variablePx, 2);
    expect(measured.computedPx).not.toBeCloseTo(measured.inheritedPx, 2);

    /*
     * (b) The viewBox mapping, which IS R4's measurement path (`audit.ts:83`: `px = units × scale`).
     *
     * The floor is the Hindi one because the lab opens on §3.1's Hindi scene with the level control
     * on `primary`. Read from `fontFloorPx` rather than written as 16, so a change to the rule moves
     * this assertion with it.
     */
    const expectedScale = Math.min(measured.innerWidth / 160, measured.innerHeight / 100);
    expect(measured.scale).toBeGreaterThan(0);
    expect(measured.scale).toBeCloseTo(expectedScale, 1);
    expect(measured.computedPx * measured.scale).toBeGreaterThanOrEqual(
      fontFloorPx("primary", "hi"),
    );
  });

  test("the control: an unresolvable var() falls back to the inherited size", async ({ page }) => {
    /*
     * (c) Without this, the test above proves nothing about itself.
     *
     * Same element, same attribute, a variable that does not exist. If this ALSO resolved to the
     * label's size, assertion (a) would be passing for some reason other than substitution.
     */
    await page.goto("/board-lab");
    const frame = await drawnFrame(page);
    const control = await frame.evaluate((selector) => {
      const root = document.querySelector<SVGSVGElement>(selector);
      if (!root) return null;
      const probe = document.createElementNS("http://www.w3.org/2000/svg", "text");
      probe.setAttribute("font-size", "var(--nope)");
      probe.textContent = "probe";
      root.appendChild(probe);
      const sizes = {
        probePx: parseFloat(getComputedStyle(probe).fontSize),
        inheritedPx: parseFloat(getComputedStyle(root).fontSize),
      };
      probe.remove();
      return sizes;
    }, SCENE_ROOT);

    expect(control?.probePx).toBeCloseTo(control?.inheritedPx ?? -1, 2);
  });
});

test.describe("the frame serves the engine it was built with", () => {
  test("the board bundle is served, not a 404", async ({ page }) => {
    // `prebuild` builds it (`fab91f0`) and `webServer` runs `pnpm build`. Asserted rather than
    // assumed, because a missing bundle makes every scene silently never render.
    expect((await page.request.get("/vendor/board.iife.js")).status()).toBe(200);
  });

  test("each scene rewrites the document's language, whatever the frame opened in", async ({
    page,
  }) => {
    /*
     * Criterion 6 with real layout. The lab opens on §3.1's Hindi scene; switching to an English one
     * must move the attribute the OTHER way, because font fallback and screen readers both read it,
     * and a stale `hi-IN` on an English board is C3 failing silently in the opposite direction.
     */
    await page.goto("/board-lab");
    const frame = await drawnFrame(page);
    const languageOf = () => frame.evaluate(() => document.documentElement.lang);
    expect(await languageOf()).toBe(LANGUAGES.hi.htmlLang);

    await page.getByLabel("Scene").selectOption("rainfall");
    await expect.poll(languageOf).toBe(LANGUAGES.en.htmlLang);
  });
});

/** The frame's boot id, set once per DOCUMENT, so a reload necessarily changes it. */
async function bootId(page: Page): Promise<number | undefined> {
  const frame = await boardFrame(page);
  return frame.evaluate(() => (window as { __bbBoot?: number }).__bbBoot);
}

test.describe("D2 — one frame for the life of the class", () => {
  /**
   * The assertion is the boot id and the load count, never the locator.
   *
   * A locator re-resolves after a remount and would happily "find the iframe" again, so
   * `toBeVisible` proves nothing here. `ready` cannot carry it either: `bridge.ts:86` latches on
   * `connected` and `:77` latches `ready`, so the parent counts exactly one on a healthy frame AND
   * on the remount this test exists to catch.
   */
  test("a step change keeps the same document", async ({ page }) => {
    await page.goto(classroomUrl(TOPIC));
    await enterClass(page);
    const before = await bootId(page);
    expect(before).toBeGreaterThan(0);

    await pauseClass(page);
    await goToNextStep(page);

    expect(await bootId(page)).toBe(before);
    await expect(page.locator(BOARD)).toHaveAttribute("data-board-loads", "1");
  });

  test("error → retry keeps the same document", async ({ page }) => {
    /*
     * The transition criterion 1 is really about, and the one the old three-way ternary broke: the
     * stage subtree was replaced by the error slate, so the frame died and a retry rebooted it.
     *
     * The failure is forced at the network rather than with a dead lesson id, because a 404 never
     * reaches the error phase — `resume.spec.ts` asserts it silently buys a new class instead.
     */
    await page.route("**/v1/lessons", (route) => route.abort());
    await page.goto(classroomUrl(TOPIC));

    const retry = page.getByRole("button", { name: strings("en").classroom.tryAgain });
    await expect(retry).toBeVisible();

    // The frame is mounted UNDER the slate. Before this slice there was nothing here to read.
    const before = await bootId(page);
    expect(before).toBeGreaterThan(0);

    await page.unroute("**/v1/lessons");
    await retry.click();
    await enterClass(page);

    expect(await bootId(page)).toBe(before);
    await expect(page.locator(BOARD)).toHaveAttribute("data-board-loads", "1");
  });
});
