// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LAB_FIXTURES } from "./fixtures";

/**
 * The lab shows the same scene text the engine's own suite parses.
 *
 * A copy is allowed when a test proves it is still a copy — the `vendorPaths.test.ts` and
 * `constants.pin.test.ts` pattern. The alternative, having `render.scenes.test.ts` import this
 * route's module, points the engine's test suite at an app route; the grep points the app route at
 * the suite, which is the direction the dependency actually runs.
 *
 * What it buys: if somebody "tidies" a fixture here, the lab stops showing the picture the unit
 * tests reason about, and a Playwright failure on `/board-lab` would then be unreproducible in
 * vitest. That is exactly the gap D7 exists to close.
 */

const SCENES_SUITE = join(import.meta.dirname, "../../board-engine/render.scenes.test.ts");

describe("lab fixtures", () => {
  const suite = readFileSync(SCENES_SUITE, "utf8");

  it("reads a suite that still contains scene text, so a rename cannot make this vacuous", () => {
    expect(suite).toContain("S flat_vector hi");
    expect(LAB_FIXTURES).toHaveLength(3);
  });

  it.each(LAB_FIXTURES.map((fixture) => [fixture.id, fixture.text] as const))(
    "%s is §3.1's text verbatim",
    (_id, text) => {
      expect(suite).toContain(text);
    },
  );

  it("declares the preset and language each scene's header names", () => {
    for (const fixture of LAB_FIXTURES) {
      expect(fixture.text.split("\n")[0]).toBe(`S ${fixture.preset} ${fixture.lang}`);
    }
  });

  /* Two of the three cannot be drawn by this slice, and the route says which task owns each. A
     fixture whose note went stale would tell the next reader the engine is more finished than it is. */
  it("names the owning task for exactly the two scenes this slice cannot draw", () => {
    const pending = LAB_FIXTURES.filter((fixture) => fixture.pending !== null);
    expect(pending.map((fixture) => fixture.id)).toEqual(["water-cycle", "rainfall"]);
    expect(pending[0]?.pending).toContain("1.8b");
    expect(pending[1]?.pending).toContain("1.8c");
  });
});
