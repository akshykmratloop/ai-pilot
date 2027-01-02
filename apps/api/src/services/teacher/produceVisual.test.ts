import type { LessonStep } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../../providers/llm/fake/provider";
import { GOOD_SVG } from "../../test/fixtures";
import { produceVisual, type ProducerDeps } from "./produceVisual";

/**
 * The seam, tested at the seam.
 *
 * Three call sites route through `produceVisual`, so this is the only place that can prove a flip
 * of `VISUAL_FORMAT` reaches all three — and, more importantly, that the parameter the scene path
 * cannot use is dropped LOUDLY. A silently ignored `runtimeError` is how a repair stops repairing
 * while every test still passes.
 */

const SCENE = 'S flat_vector en\nbox a 10 10 30 20 "Leaf" g\ncirc b 80 50 8 "Sun" y';

const step: LessonStep = {
  index: 2,
  title: "How a leaf works",
  narration: "A leaf catches sunlight.",
  caption: "Sunlight becomes food",
  visualBrief: "A leaf with arrows",
  visualKind: "svg",
  style: "flat_vector",
  labels: [],
};

const IDENTITY = {
  visualId: "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21",
  stepIndex: 2,
  origin: "plan" as const,
};

interface Harness {
  deps: ProducerDeps;
  llm: FakeLlmProvider;
  infos: Array<{ context: Record<string, unknown>; message: string }>;
}

function harness(visualFormat: "scene" | "html"): Harness {
  const infos: Harness["infos"] = [];
  const llm = new FakeLlmProvider(
    () => ({}),
    (request) => (request.tier === "scene" ? SCENE : GOOD_SVG),
  );
  return {
    llm,
    infos,
    deps: {
      llm,
      log: {
        warn: () => undefined,
        info: (context, message) => void infos.push({ context, message }),
      },
      visualFormat,
      visualMaxTokens: { svg: 3500, canvas: 5000, three: 6000 },
      sceneMaxTokens: 1200,
    },
  };
}

const draw = (h: Harness, runtimeError?: string) =>
  produceVisual(h.deps, "Photosynthesis", "primary", "en", step, IDENTITY, {
    ...(runtimeError !== undefined ? { runtimeError } : {}),
  });

describe("produceVisual", () => {
  it("draws HTML on the shipped default, asking the visual tier", async () => {
    const h = harness("html");
    const item = await draw(h);
    expect(item.body.format).toBe("html");
    expect(h.llm.calls[0]?.tier).toBe("visual");
    expect(h.llm.calls[0]?.maxTokens).toBe(3500);
  });

  it("draws a scene when the flag says scene, asking the scene tier and its own ceiling", async () => {
    const h = harness("scene");
    const item = await draw(h);
    expect(item.body).toMatchObject({ format: "scene", preset: "flat_vector", text: SCENE });
    expect(h.llm.calls[0]?.tier).toBe("scene");
    expect(h.llm.calls[0]?.maxTokens).toBe(1200);
  });

  it("carries the identity through unchanged on both paths", async () => {
    for (const format of ["html", "scene"] as const) {
      const item = await draw(harness(format));
      expect(item).toMatchObject({ ...IDENTITY, lang: "en", style: "flat_vector" });
    }
  });

  describe("the runtimeError the scene path cannot use", () => {
    it("reaches the HTML prompt, which is what a repair is for", async () => {
      const h = harness("html");
      await draw(h, "TypeError: x is not a function");
      expect(h.llm.calls[0]?.prompt).toContain("TypeError: x is not a function");
      expect(h.infos).toEqual([]);
    });

    /**
     * Not a silent drop. `redraw.ts` passes this on every repair, and on the scene path there is
     * nothing to rewrite around — nothing the model wrote executes, so the frame reports
     * `render_error` per `visualId` instead. The log line is the difference between a documented
     * decision and the "never silently catch" smell.
     */
    it("is logged and dropped on the scene path, naming the picture and the reason", async () => {
      const h = harness("scene");
      const item = await draw(h, "TypeError: x is not a function");

      expect(item.body.format).toBe("scene");
      expect(h.llm.calls[0]?.prompt).not.toContain("TypeError");
      expect(h.infos).toHaveLength(1);
      expect(h.infos[0]?.context).toMatchObject({
        reason: "scene_has_no_runtime",
        visualId: IDENTITY.visualId,
        stepIndex: 2,
      });
    });

    it("logs nothing when there was no runtime error to drop", async () => {
      const h = harness("scene");
      await draw(h);
      expect(h.infos).toEqual([]);
    });
  });
});
