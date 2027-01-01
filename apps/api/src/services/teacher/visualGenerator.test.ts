import type { LessonStep, VisualKind } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../../providers/llm/fake/provider";
import { GOOD_SVG } from "../../test/fixtures";
import { generateVisual, visualBudget, type VisualBudget } from "./visualGenerator";

/**
 * The output ceiling, per kind, and the report that it was hit.
 *
 * One number for all three kinds (8000) was chosen for the largest and paid for by every svg.
 * Lowering svg to 3500 is the riskiest part of the quality floor, because a picture cut off at
 * its ceiling is a BROKEN picture — which is K3 — so these tests pin both halves: the number
 * asked for, and the count when it is reached.
 */

const MAX_TOKENS: Record<VisualKind, number> = { svg: 3500, canvas: 5000, three: 6000 };

function step(kind: VisualKind): LessonStep {
  return {
    index: 0,
    title: "How a leaf works",
    narration: "A leaf catches sunlight.",
    caption: "Sunlight becomes food",
    visualBrief: "A leaf with arrows",
    visualKind: kind,
    style: "flat_vector",
    labels: [],
  };
}

const IDENTITY = {
  visualId: "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21",
  stepIndex: 0,
  origin: "plan" as const,
};

const draw = (llm: FakeLlmProvider, kind: VisualKind, budget: VisualBudget) =>
  generateVisual(llm, budget, "Photosynthesis", "primary", "en", step(kind), IDENTITY);

describe("per-kind output ceilings", () => {
  it.each([
    ["svg", 3500],
    ["canvas", 5000],
    ["three", 6000],
  ] as const)("asks for %s's own ceiling of %i", async (kind, expected) => {
    const llm = new FakeLlmProvider(
      () => ({}),
      () => GOOD_SVG,
    );
    await draw(llm, kind, { maxTokens: MAX_TOKENS });
    expect(llm.calls[0]?.maxTokens).toBe(expected);
  });

  /** The ceilings are config, so a test has to be able to drive them to another value. */
  it("takes the ceilings from the dependencies, never from a constant here", async () => {
    const llm = new FakeLlmProvider(
      () => ({}),
      () => GOOD_SVG,
    );
    const budget = visualBudget({ visualMaxTokens: { svg: 999, canvas: 1, three: 2 } });
    await draw(llm, "svg", budget);
    expect(llm.calls[0]?.maxTokens).toBe(999);
  });
});

describe("a picture that stopped at its ceiling", () => {
  /**
   * `truncated` is `stop_reason === "max_tokens"` in the vendor mapper, so this is the model's
   * own reason for stopping rather than a guess from the output's shape.
   */
  it("is counted, with the kind that ran out", async () => {
    const llm = new FakeLlmProvider(
      () => ({}),
      () => GOOD_SVG,
      true,
      () => ({ truncated: true }),
    );
    const hit: VisualKind[] = [];
    await draw(llm, "three", { maxTokens: MAX_TOKENS, onTruncated: (kind) => hit.push(kind) });
    expect(hit).toEqual(["three"]);
  });

  it("is not counted when the model simply finished", async () => {
    const llm = new FakeLlmProvider(
      () => ({}),
      () => GOOD_SVG,
    );
    const hit: VisualKind[] = [];
    await draw(llm, "svg", { maxTokens: MAX_TOKENS, onTruncated: (kind) => hit.push(kind) });
    expect(hit).toEqual([]);
  });

  /** A lesson with nothing measuring it must still draw, so the report is optional. */
  it("draws normally when nothing is listening", async () => {
    const llm = new FakeLlmProvider(
      () => ({}),
      () => GOOD_SVG,
      true,
      () => ({ truncated: true }),
    );
    const item = await draw(llm, "svg", { maxTokens: MAX_TOKENS });
    expect(item.body.format).toBe("html");
  });
});

describe("the lint repair attempt", () => {
  /** The second call is the same picture, so it gets the same kind's ceiling, not the default. */
  it("spends the same kind's ceiling on the retry", async () => {
    let call = 0;
    const llm = new FakeLlmProvider(
      () => ({}),
      // First answer fails lint on a real rule (an html wrapper), second is good.
      () => (call++ === 0 ? "<html><body><svg></svg></body></html>" : GOOD_SVG),
    );
    await draw(llm, "canvas", { maxTokens: MAX_TOKENS });
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls.map((c) => c.maxTokens)).toEqual([5000, 5000]);
  });
});
