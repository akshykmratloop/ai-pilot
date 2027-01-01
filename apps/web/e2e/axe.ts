import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";
import type axeLib from "axe-core";

/**
 * axe in a real browser, with `color-contrast` ENABLED.
 *
 * This is the other half of `src/design/a11y.test.tsx`, which disables that one rule because jsdom
 * performs no layout and loads no CSS, so axe can resolve no colour and reports the rule
 * *incomplete* rather than *pass*. Here a browser has both.
 *
 * What a browser run does NOT add is palette truth — every declared pair in both themes is already
 * proven as arithmetic in `tokens.contrast.test.ts`. What it adds is binding-level truth: whether a
 * rendered element really resolves to those tokens, plus the pairs nobody declared (disabled
 * controls, placeholders, translucent layers) and the screens jsdom never renders at all.
 *
 * No new dependency: `axe-core` is already a devDependency for the unit run and ships `axe.min.js`
 * as a standalone browser bundle, so the whole mechanism is a script tag and an evaluate. Context7:
 * `/dequelabs/axe-core`.
 *
 * `createRequire`, not bare `require`: `package.json` is `"type": "module"`, so Playwright loads
 * these files as ESM and `require` is a ReferenceError.
 */

declare global {
  interface Window {
    axe: typeof axeLib;
  }
}

const AXE_BUNDLE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/**
 * Nodes whose `color-contrast` result axe cannot resolve, and the reason each one is acceptable.
 *
 * **Starts empty, and an entry may only be added after the node has been SEEN in a real run**, with
 * the reason written from what was observed. The list exists so that an exception is a decision with
 * a stated reason rather than a way to make the suite green — the same rule
 * `tokens.contrast.test.ts` applies to its own exclusions.
 *
 * Why incomplete must be treated as a finding at all: axe returns `color-contrast` as *incomplete*
 * — neither pass nor violation — when it cannot determine the effective background, which is what
 * happens over `color-mix()` and stacked `opacity`. Those are exactly the elements this file exists
 * to check, so counting only violations would make a green run as blind as the jsdom one.
 */
export const CONTRAST_INCOMPLETE_EXCEPTIONS: ReadonlyArray<{ selector: string; reason: string }> = [
  {
    selector: 'button[aria-label="Speak slower"]',
    reason:
      'axe 4.14.1 answers "Element content contains only non-text characters" — observed, not ' +
      "guessed. The glyph is U+2212 MINUS SIGN, which axe does not count as text, so it declines " +
      "to measure rather than finding a fault; the neighbouring faster button is identical in " +
      "every way except that its U+002B ASCII PLUS does count, and is not reported. The pair " +
      "itself (--text-dim on --surface) is proven at both themes in tokens.contrast.test.ts, and " +
      "U+2212 is the correct minus to set beside a plus, so the glyph stays.",
  },
];

const OPTIONS: axeLib.RunOptions = { resultTypes: ["violations", "incomplete"] };

export async function injectAxe(page: Page): Promise<void> {
  await page.addScriptTag({ path: AXE_BUNDLE });
}

/** Runs every rule, contrast included. The board iframe is out of scope — see the spec. */
export async function runAxe(page: Page): Promise<axeLib.AxeResults> {
  return page.evaluate((options) => window.axe.run(document, options), OPTIONS);
}

const describeNode = (node: axeLib.NodeResult): string => node.target.join(" ");

/** axe's wording when it cannot sample a background because something sits over the element. */
const OBSCURED = "partially obscured by another element";

/**
 * Is the node merely CLIPPED by its own scroll container, rather than COVERED by something else?
 *
 * axe gives the same "partially obscured" answer to both, and they are not the same thing. A row at
 * the fold of a scrolling list is that list working — `StepRail`'s `<ol>` is `overflow-y-auto` under
 * a `max-h-40` nav, so at 1280 its third item genuinely straddles the bottom edge. An element with
 * another element painted over its text is a defect.
 *
 * `elementsFromPoint` tells them apart exactly: if everything above the node's centre is the node
 * itself or one of its ancestors, nothing is covering it. Measured on the real page rather than
 * reasoned about, and deliberately applied ONLY to this one message — every other reason axe can
 * give still needs an explicit entry in the exception list above, or the node fails.
 */
async function onlyClippedByAncestors(page: Page, node: axeLib.NodeResult): Promise<boolean> {
  const [selector] = node.target;
  if (node.target.length !== 1 || typeof selector !== "string") return false;

  return page.evaluate((target) => {
    const element = document.querySelector(target);
    if (element === null) return false;
    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return false;

    const above = document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (!above.includes(element)) return false;
    return above.every((candidate) => candidate === element || candidate.contains(element));
  }, selector);
}

/**
 * The node, plus the reason axe gave for it.
 *
 * Without the reason a failure says only which selector was unresolvable, which leaves whoever reads
 * it to re-derive from the source what axe already knew — and the exception list is only allowed to
 * record reasons that were *observed*, so the reason has to reach the report.
 */
const describeWhy = (node: axeLib.NodeResult): string => {
  const messages = [...node.any, ...node.all, ...node.none]
    .map((check) => check.message)
    .filter((message) => message.length > 0);
  return `${describeNode(node)} — ${messages.join("; ") || "no reason given"}`;
};

/**
 * Assert the accessibility bar for one surface at one width.
 *
 * Serious and critical violations fail. Lower impacts are recorded as annotations so they are
 * visible in the report without failing the build — the same choice `enterClass` makes, and the
 * reason neither uses `console.log`.
 */
export async function expectAccessible(page: Page, where: string): Promise<void> {
  const results = await runAxe(page);

  const minor = results.violations.filter(
    (violation) => violation.impact !== "serious" && violation.impact !== "critical",
  );
  for (const violation of minor) {
    test.info().annotations.push({
      type: "axe",
      description: `${where}: ${violation.id} (${violation.impact}) on ${violation.nodes.length} node(s)`,
    });
  }

  const blocking = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map(
      (violation) =>
        `${violation.id} (${violation.impact}) on ${violation.nodes.map(describeNode).join(", ")}`,
    );
  expect(blocking, `serious or critical axe violations at ${where}`).toEqual([]);

  const candidates = (results.incomplete ?? [])
    .filter((result) => result.id === "color-contrast")
    .flatMap((result) => result.nodes)
    .filter(
      (node) =>
        !CONTRAST_INCOMPLETE_EXCEPTIONS.some((exception) =>
          describeNode(node).includes(exception.selector),
        ),
    );

  const unresolved: string[] = [];
  for (const node of candidates) {
    if (describeWhy(node).includes(OBSCURED) && (await onlyClippedByAncestors(page, node))) {
      test.info().annotations.push({
        type: "axe",
        description: `${where}: ${describeNode(node)} is clipped at a scroll boundary, not covered`,
      });
      continue;
    }
    unresolved.push(describeWhy(node));
  }
  expect(unresolved, `contrast axe could not resolve at ${where}`).toEqual([]);
}
