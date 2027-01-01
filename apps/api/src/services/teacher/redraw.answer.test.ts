import { ANSWER_VISUAL_INDEX, type RepairVisualRequest } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { GOOD_SVG, collect, makeDeps, noAbort } from "../../test/fixtures";
import { createLessonEvents } from "../lessonService";
import { repairVisualEvents } from "../repairService";

/**
 * What task 1.12 actually removed from a redrawn answer: the guess.
 *
 * Before this, a repair of an answer's picture got a generic caption, a generic brief and the
 * lesson's default style, because none of the real ones had been kept — the comments at
 * `redraw.ts` said exactly that and named this task. The caption and the brief now come from the
 * recorded exchange, and the style and technique from the stored board item, so the student gets
 * their own picture back rather than a plausible substitute for it.
 *
 * Its own file because `repairService.test.ts` is at the 200-line limit, and because these are
 * about the reconstruction rather than about the repair route.
 */

const VISUAL_ID = "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21";

const repairOf = (origin: RepairVisualRequest["origin"] = "talk"): RepairVisualRequest => ({
  errorMessage: "Error",
  visualId: VISUAL_ID,
  origin,
});

const EXCHANGE = {
  question: "Why is the sky blue?",
  answer: "Short wavelengths scatter most.",
  caption: "Blue scatters the most",
  visualBrief: "A beam of sunlight splitting in the air",
};

async function startLesson(deps: ReturnType<typeof makeDeps>): Promise<string> {
  const events = await collect(
    createLessonEvents(
      deps,
      { topic: "Photosynthesis", level: "primary", lang: "en", style: "auto" },
      noAbort(),
    ),
  );
  const plan = events.find((event) => event.type === "plan");
  if (plan?.type !== "plan") throw new Error("no plan");
  return plan.plan.lessonId;
}

async function redrawAnswer(deps: ReturnType<typeof makeDeps>, lessonId: string) {
  deps.llm.calls.length = 0;
  const events = await collect(
    repairVisualEvents(deps, lessonId, ANSWER_VISUAL_INDEX, repairOf(), noAbort()),
  );
  return { events, prompt: deps.llm.calls.map((call) => call.prompt).join("\n") };
}

describe("redrawing an answer's picture", () => {
  it("takes the caption and the brief from the exchange that produced it", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    deps.store.recordExchange(id, EXCHANGE);

    const { prompt } = await redrawAnswer(deps, id);
    expect(prompt).toContain("A beam of sunlight splitting in the air");
    expect(prompt).toContain("Blue scatters the most");
    // The generic copy the old reconstruction invented is gone, not merely outvoted.
    expect(prompt).not.toContain("An illustration of the answer");
    expect(prompt).not.toContain("Answer visual");
  });

  it("takes the style and the technique from the picture that is on screen", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    deps.store.recordExchange(id, EXCHANGE);
    deps.store.saveItem(id, {
      visualId: VISUAL_ID,
      stepIndex: ANSWER_VISUAL_INDEX,
      origin: "talk",
      lang: "en",
      style: "doodle",
      body: { format: "html", kind: "canvas", html: GOOD_SVG },
    });

    const { events } = await redrawAnswer(deps, id);
    // Neither value is guessable from the plan: the lesson's choice is "auto" and every planned
    // step in the fixture is an svg.
    expect(events[0]).toMatchObject({ item: { style: "doodle", body: { kind: "canvas" } } });
  });

  /**
   * The fallbacks are still there for a picture the store no longer holds — an evicted answer, or
   * a class that began before the store kept items — and they say what they are rather than
   * presenting themselves as the student's own picture.
   */
  it("falls back to the lesson's style and an svg when the stored picture is gone", async () => {
    const deps = makeDeps();
    const id = await startLesson(deps);
    deps.store.recordExchange(id, { ...EXCHANGE, visualBrief: null });

    const { events, prompt } = await redrawAnswer(deps, id);
    expect(events[0]).toMatchObject({ item: { body: { kind: "svg" } } });
    expect(prompt).toContain("An illustration of the answer");
  });
});
