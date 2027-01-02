import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLE_DRAWN, EXAMPLE_SKIPPED, SCENE_SYSTEM } from "./scene";

/**
 * The two worked scenes in the prompt are §3.1's own text, and this proves they still are.
 *
 * Same argument as `app/board-lab/fixtures.test.ts`, which greps the same suite: an example I write
 * encodes what I BELIEVE the parser accepts, and testing against the plan's text found four defects
 * in slice 1 — two of them inside §3.1 itself. A few-shot example that has quietly drifted from the
 * grammar is worse than none, because it teaches the drift with the authority of an example.
 *
 * The grep runs toward the engine's suite rather than importing this module into it, because that is
 * the direction the dependency actually runs: the prompt is a consumer of the grammar, never its
 * definition. Reading across packages is the same move `vendorPaths.test.ts` makes.
 */

const SCENES_SUITE = join(
  import.meta.dirname,
  "../../../../../web/src/board-engine/render.scenes.test.ts",
);

describe("scene prompt examples", () => {
  const suite = readFileSync(SCENES_SUITE, "utf8");

  it("reads a suite that still holds scene text, so a rename cannot make this vacuous", () => {
    expect(suite).toContain("S flat_vector hi");
    expect(suite.length).toBeGreaterThan(500);
  });

  it.each([
    ["the fully drawn example", EXAMPLE_DRAWN],
    ["the skipped counter-example", EXAMPLE_SKIPPED],
  ])("%s is §3.1's text verbatim", (_name, text) => {
    expect(suite).toContain(text);
  });

  it("puts both of them in the prefix the model is actually sent", () => {
    expect(SCENE_SYSTEM).toContain(EXAMPLE_DRAWN);
    expect(SCENE_SYSTEM).toContain(EXAMPLE_SKIPPED);
  });

  /**
   * The counter-example only teaches anything if it is labelled as one. Without this a model reads
   * two examples and imitates whichever is closer to its topic — and the second one is a chart,
   * which is the single most tempting wrong answer for any quantitative step until 1.8c lands.
   */
  it("labels the counter-example as a scene the board cannot draw", () => {
    const drawnAt = SCENE_SYSTEM.indexOf(EXAMPLE_DRAWN);
    const skippedAt = SCENE_SYSTEM.indexOf(EXAMPLE_SKIPPED);
    expect(drawnAt).toBeGreaterThan(-1);
    expect(skippedAt).toBeGreaterThan(drawnAt);

    const between = SCENE_SYSTEM.slice(drawnAt + EXAMPLE_DRAWN.length, skippedAt);
    expect(between).toContain("COUNTER-EXAMPLE");
    expect(between).toContain("skips");
  });
});
