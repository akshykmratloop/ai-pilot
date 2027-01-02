import { expect, type Frame, type Page } from "@playwright/test";

/**
 * Reaching into the persistent board's frame — the part three specs all need and each had its own
 * copy of.
 *
 * `board.spec.ts` and `scene.spec.ts` both declared `SCENE_ROOT` and `BOARD` themselves, and slice
 * 2c was about to add a third. Two readers of one contract, each written against itself, is how
 * this engine shipped two blank boards in slice 3; a selector is a contract like any other, and a
 * rename to `render.ts`'s root class should break one import rather than silently miss one spec.
 */

/** The class the engine puts on every scene root (`render.ts`'s `makeRoot`). */
export const SCENE_ROOT = "svg.board-scene";

/**
 * Scoped to the persistent board, because the classroom has TWO boards.
 *
 * `createBridge` writes `data-board-loads` on whichever iframe it is given, and `Blackboard` uses it
 * too — so an unscoped `iframe[data-board-loads]` resolves to both the HTML picture's frame and this
 * one. The wrapper's test id is the only thing that tells them apart.
 */
export const BOARD = '[data-testid="persistent-board"] iframe';

/**
 * The frame's own `Frame` handle, which is what `evaluate` needs.
 *
 * A `FrameLocator` can query across the sandbox's opaque origin but cannot evaluate, and the page
 * itself cannot reach in at all — `contentDocument` is null without `allow-same-origin`, which is
 * the security property slice 3 keeps. Playwright attaches over CDP, so it can do what the page
 * cannot; `contentFrame()` on the element handle is what crosses that boundary.
 */
export async function boardFrame(page: Page): Promise<Frame> {
  const iframe = page.locator(BOARD);
  await expect(iframe).toHaveAttribute("data-board-loads", "1");
  const frame = await (await iframe.elementHandle())?.contentFrame();
  if (!frame) throw new Error("the persistent board frame never attached");
  return frame;
}

/** The same frame, once it has drawn. */
export async function drawnFrame(page: Page): Promise<Frame> {
  await expect(page.frameLocator(BOARD).locator(SCENE_ROOT)).toBeAttached();
  return boardFrame(page);
}

/**
 * Every element kind a scene can produce, counted inside the frame.
 *
 * Paths are split by `transform` because the two kinds mean opposite things and a single total
 * cannot tell them apart: a stencil `ico` carries `translate(x y) scale(s)` from `renderers/svg.ts`,
 * and a sketched mark carries none at all because rough emits absolute coordinates.
 */
export function countMarks(frame: Frame) {
  return frame.evaluate((selector) => {
    const root = document.querySelector<SVGSVGElement>(selector);
    if (!root) return null;
    const plain = [...root.querySelectorAll("path:not([transform])")];
    return {
      preset: getComputedStyle(root).getPropertyValue("--preset").trim(),
      ellipse: root.querySelectorAll("ellipse").length,
      rect: root.querySelectorAll("rect").length,
      line: root.querySelectorAll("line").length,
      path: root.querySelectorAll("path").length,
      plainPaths: plain.length,
      curved: plain.filter((mark) => (mark.getAttribute("d") ?? "").includes("C")).length,
      variableStroked: plain.filter(
        (mark) => mark.getAttribute("stroke-width") === "var(--stroke-w)",
      ).length,
      polygon: root.querySelectorAll("polygon").length,
    };
  }, SCENE_ROOT);
}
