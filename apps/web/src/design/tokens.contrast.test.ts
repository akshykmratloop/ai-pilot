// @vitest-environment node
import { describe, expect, it } from "vitest";
import { contrastRatio, linearise, relativeLuminance } from "./contrast";
import {
  BOARD_CONTRAST_PAIRS,
  BOARD_TOKENS,
  CONTRAST_PAIRS,
  DECORATIVE_ROLES,
  PAPER_TOKENS_DARK,
  PAPER_TOKENS_LIGHT,
} from "./tokens";

const THEMES = [
  { name: "light", tokens: PAPER_TOKENS_LIGHT },
  { name: "dark", tokens: PAPER_TOKENS_DARK },
] as const;

describe("WCAG arithmetic", () => {
  it("anchors on the two colours whose ratio is fixed by the spec", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("is order-independent", () => {
    expect(contrastRatio("#1d2925", "#f6f1e7")).toBeCloseTo(
      contrastRatio("#f6f1e7", "#1d2925"),
      10,
    );
  });

  it("linearises both sides of the sRGB knee", () => {
    expect(linearise(0)).toBe(0);
    expect(linearise(255)).toBeCloseTo(1, 10);
    // 10/255 = 0.0392 sits below the 0.04045 threshold, so it takes the linear branch.
    expect(linearise(10)).toBeCloseTo(10 / 255 / 12.92, 10);
  });

  it("rejects anything that is not #rrggbb, rather than scoring it", () => {
    expect(() => relativeLuminance("red")).toThrow(/Not a #rrggbb colour/);
    expect(() => relativeLuminance("#abc")).toThrow(/Not a #rrggbb colour/);
  });
});

describe.each(THEMES)("paper contrast — $name theme", ({ tokens }) => {
  it.each(CONTRAST_PAIRS)("$fg on $bg clears $min:1", ({ fg, bg, min }) => {
    expect(contrastRatio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(min);
  });
});

/** The board is constant in both themes, so these run once. */
describe("board contrast", () => {
  it.each(BOARD_CONTRAST_PAIRS)("%s is readable on the board", (token) => {
    expect(contrastRatio(BOARD_TOKENS[token], BOARD_TOKENS["--board-bg"])).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

describe("the exclusion list is honest", () => {
  /**
   * The point of this test is that excluding a role is a decision with a reason, not a way to make
   * the suite green. If `--accent` ever clears 4.5:1 it should be asserted, not excluded.
   */
  it("every excluded role carries a stated reason", () => {
    for (const [role, reason] of Object.entries(DECORATIVE_ROLES)) {
      expect(reason.trim().length, `${role} is excluded without a reason`).toBeGreaterThan(10);
    }
  });

  it("no excluded role is also asserted", () => {
    const asserted = new Set<string>(CONTRAST_PAIRS.flatMap((pair) => [pair.fg, pair.bg]));
    for (const role of Object.keys(DECORATIVE_ROLES)) {
      expect(asserted.has(role), `${role} is both asserted and excluded`).toBe(false);
    }
  });
});
