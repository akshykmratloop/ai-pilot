import type { LessonStep } from "@aipilot/protocol";
import { BoardItemSchema } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../../providers/llm/fake/provider";
import { SceneRejectedError, generateScene, sceneBudget } from "./sceneGenerator";

const GOOD_SCENE = 'S flat_vector en\nbox a 10 10 30 20 "Leaf" g\ncirc b 80 50 8 "Sun" y';

function step(overrides: Partial<LessonStep> = {}): LessonStep {
  return {
    index: 0,
    title: "How a leaf works",
    narration: "A leaf catches sunlight. It makes food.",
    caption: "Sunlight becomes food",
    visualBrief: "A leaf with arrows",
    visualKind: "svg",
    style: "flat_vector",
    labels: [],
    ...overrides,
  };
}

const IDENTITY = {
  visualId: "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21",
  stepIndex: 0,
  origin: "plan" as const,
};

const draw = (llm: FakeLlmProvider, over: Partial<LessonStep> = {}, maxTokens = 1200) =>
  generateScene(llm, { maxTokens }, "Photosynthesis", "primary", "en", step(over), IDENTITY);

const fake = (text: (call: number) => string) => {
  let call = 0;
  return new FakeLlmProvider(
    () => ({}),
    () => text(call++),
  );
};

describe("generateScene", () => {
  it("returns an item the protocol accepts, with the text the model wrote", async () => {
    const llm = fake(() => GOOD_SCENE);
    const item = await draw(llm);

    // Parsed, not shape-checked by hand: `board.ts`'s superRefine is what requires `style` and
    // `body.preset` to agree, and asserting the fields separately would pass while they disagreed.
    expect(() => BoardItemSchema.parse(item)).not.toThrow();
    expect(item.body).toEqual({
      format: "scene",
      version: 1,
      preset: "flat_vector",
      lang: "en",
      text: GOOD_SCENE,
      rev: 0,
    });
  });

  it("asks the scene tier, not the visual one, so the gate can tell the two apart", async () => {
    const llm = fake(() => GOOD_SCENE);
    await draw(llm);
    expect(llm.calls[0]?.tier).toBe("scene");
    expect(llm.calls[0]?.reasoning).toBe("none");
  });

  it("takes its ceiling from the dependencies, never from a constant here", async () => {
    const llm = fake(() => GOOD_SCENE);
    await draw(llm, {}, 777);
    expect(llm.calls[0]?.maxTokens).toBe(777);

    const budget = sceneBudget({ sceneMaxTokens: 1234 });
    expect(budget.maxTokens).toBe(1234);
  });

  /** A scene cut off at its ceiling is a broken scene — K3 — so it is counted, not assumed away. */
  it("reports a truncated scene as a scene, under the tier's own name", async () => {
    const hits: string[] = [];
    const llm = new FakeLlmProvider(
      () => ({}),
      () => GOOD_SCENE,
      true,
      () => ({ truncated: true }),
    );
    await generateScene(
      llm,
      { maxTokens: 1200, onTruncated: (kind) => hits.push(kind) },
      "Photosynthesis",
      "primary",
      "en",
      step(),
      IDENTITY,
    );
    expect(hits).toEqual(["scene"]);
  });

  it("forwards onVisualTruncated through sceneBudget, and omits it when absent", () => {
    const hits: string[] = [];
    expect(
      sceneBudget({ sceneMaxTokens: 1, onVisualTruncated: (k) => hits.push(k) }).onTruncated,
    ).toBeTypeOf("function");
    expect("onTruncated" in sceneBudget({ sceneMaxTokens: 1 })).toBe(false);
  });

  it("unwraps a fenced reply rather than rejecting it", async () => {
    const llm = fake(() => `Here you go:\n\`\`\`scene\n${GOOD_SCENE}\n\`\`\``);
    const item = await draw(llm);
    expect(item.body).toMatchObject({ format: "scene", text: GOOD_SCENE });
    expect(llm.calls).toHaveLength(1);
  });
});

describe("the one repair", () => {
  it("retries once when nothing in the scene draws, and keeps the second answer", async () => {
    const llm = fake((call) =>
      call === 0 ? 'S flat_vector en\ncap "just a caption"' : GOOD_SCENE,
    );
    const repairs: number[] = [];
    const item = await generateScene(
      llm,
      { maxTokens: 1200 },
      "Photosynthesis",
      "primary",
      "en",
      step(),
      IDENTITY,
      undefined,
      (index) => repairs.push(index),
    );

    expect(llm.calls).toHaveLength(2);
    expect(repairs).toEqual([0]);
    expect(item.body).toMatchObject({ text: GOOD_SCENE });
  });

  it("puts the problems and the first attempt into the repair prompt", async () => {
    const llm = fake((call) => (call === 0 ? 'S flat_vector en\ncap "nope"' : GOOD_SCENE));
    await draw(llm);

    const repair = llm.calls[1]?.prompt ?? "";
    expect(repair).toContain("the board would be blank");
    expect(repair).toContain('cap "nope"');
    // Composed on top of the original, so the brief and the labels are still in front of the model.
    expect(repair).toContain("How a leaf works");
  });

  it("throws after the repair also fails, naming what was wrong", async () => {
    const llm = fake(() => "S flat_vector en\n// nothing here");
    await expect(draw(llm)).rejects.toBeInstanceOf(SceneRejectedError);
    expect(llm.calls).toHaveLength(2);
  });

  it("does not repair a scene the lint only normalised", async () => {
    // A disagreeing header is reconciled silently; spending a paid call on it would be the
    // stricter-than-the-engine behaviour `sceneLint` exists to avoid.
    const llm = fake(() => "S anim_2d en\nbox a 10 10 30 20\ncirc b 80 50 8");
    const item = await draw(llm);
    expect(llm.calls).toHaveLength(1);
    expect(item.body).toMatchObject({ preset: "flat_vector" });
    expect(item.body.format === "scene" && item.body.text.split("\n")[0]).toBe("S flat_vector en");
  });
});

describe("the step's labels reach the model", () => {
  it("names them exactly, because R7 audits the rendered set against them", async () => {
    const llm = fake(() => GOOD_SCENE);
    await draw(llm, { labels: ["सूरज", "पत्ती"] });
    expect(llm.calls[0]?.prompt).toContain('"सूरज", "पत्ती"');
  });
});
