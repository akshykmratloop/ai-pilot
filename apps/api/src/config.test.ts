import { describe, expect, it } from "vitest";
import { loadConfig, routeLimits, visualMaxTokens } from "./config";

describe("loadConfig", () => {
  it("applies defaults", () => {
    const config = loadConfig({});
    expect(config.PORT).toBe(4000);
    expect(config.LLM_PROVIDER).toBe("anthropic");
    expect(config.RATE_LIMIT_PER_MIN).toBe(20);
    expect(config.RATE_LIMIT_WINDOW_MS).toBe(60_000);
    expect(config.MAX_BODY_BYTES).toBe(8192);
    expect(config.MAX_LESSONS).toBe(500);
  });

  // The plan schema caps a lesson at 8 steps; anything lower makes the tail of the plan
  // wait for a free slot, which is the "second wave" the board lag was traced to.
  it("defaults visual concurrency to the maximum plan length", () => {
    expect(loadConfig({}).VISUAL_CONCURRENCY).toBe(8);
  });

  it("coerces numeric strings", () => {
    expect(loadConfig({ PORT: "5050" }).PORT).toBe(5050);
  });

  it.each([
    ["PORT", "0"],
    ["PORT", "70000"],
    ["WEB_ORIGIN", "not-a-url"],
    ["LOG_LEVEL", "loud"],
    ["RATE_LIMIT_WINDOW_MS", "10"],
    ["MAX_BODY_BYTES", "100"],
    ["MAX_LESSONS", "0"],
    ["LESSON_RATE_LIMIT_PER_MIN", "0"],
    ["QUESTION_RATE_LIMIT_PER_MIN", "-1"],
    ["REPAIR_RATE_LIMIT_PER_MIN", "nope"],
    ["VISUAL_CONCURRENCY", "9"],
    // An enum, so the truthy spellings a boolean flag would have accepted are rejected
    // outright rather than quietly meaning "on".
    ["EVENTS_LEGACY", "1"],
    ["EVENTS_LEGACY", "true"],
    // Same rule for the producer switch: only the two producer names, never a truthy spelling.
    ["VISUAL_FORMAT", "svg"],
    ["VISUAL_FORMAT", "on"],
    ["VISUAL_FORMAT", "SCENE"],
  ])("rejects invalid %s=%s", (key, value) => {
    expect(() => loadConfig({ [key]: value })).toThrow();
  });

  it("keeps the retired events off unless they are asked for by name", () => {
    expect(loadConfig({}).EVENTS_LEGACY).toBe("off");
    expect(loadConfig({ EVENTS_LEGACY: "on" }).EVENTS_LEGACY).toBe("on");
  });
});

describe("visualMaxTokens", () => {
  /**
   * One ceiling per kind, because 8000 for all three was chosen for the largest and paid for by
   * every svg. Pinned because lowering svg to 3500 is the riskiest part of the quality floor: a
   * picture cut off at its ceiling is a broken picture (K3).
   */
  it("gives each picture kind its own ceiling", () => {
    expect(visualMaxTokens(loadConfig({}))).toEqual({ svg: 3500, canvas: 5000, three: 6000 });
  });

  it("takes every ceiling from the environment", () => {
    const config = loadConfig({
      VISUAL_MAX_TOKENS_SVG: "2000",
      VISUAL_MAX_TOKENS_CANVAS: "2500",
      VISUAL_MAX_TOKENS_THREE: "3000",
    });
    expect(visualMaxTokens(config)).toEqual({ svg: 2000, canvas: 2500, three: 3000 });
  });

  /** A floor low enough to be obviously wrong, so a typo fails at startup, not at draw time. */
  it("refuses a ceiling too small to draw anything with", () => {
    expect(() => loadConfig({ VISUAL_MAX_TOKENS_SVG: "100" })).toThrow();
  });

  /**
   * The scene's ceiling is one number, not three: a scene has no `VisualKind`, because the engine
   * decides how it is drawn from the preset. It is well below every HTML ceiling on purpose — that
   * gap IS the speed claim — and a truncation at it is counted, because a scene cut off is broken.
   */
  it("gives a scene its own single ceiling, under every HTML one", () => {
    const config = loadConfig({});
    expect(config.VISUAL_MAX_TOKENS_SCENE).toBe(1200);
    for (const ceiling of Object.values(visualMaxTokens(config))) {
      expect(config.VISUAL_MAX_TOKENS_SCENE).toBeLessThan(ceiling);
    }
  });

  it("takes the scene ceiling from the environment too", () => {
    expect(loadConfig({ VISUAL_MAX_TOKENS_SCENE: "900" }).VISUAL_MAX_TOKENS_SCENE).toBe(900);
    expect(() => loadConfig({ VISUAL_MAX_TOKENS_SCENE: "100" })).toThrow();
  });
});

describe("VISUAL_FORMAT", () => {
  /**
   * Default `html`, and this slice does not flip it.
   *
   * §3.9's approved behaviour: the HTML path draws every picture the product currently produces,
   * and SceneScript adherence is §9's headline risk with the only measured prior art at 9–28%.
   * Pinned so shipping the engine and switching to it stay two separate, deliberate acts.
   */
  it("keeps the HTML producer until the 1.8a gate says otherwise", () => {
    expect(loadConfig({}).VISUAL_FORMAT).toBe("html");
    expect(loadConfig({ VISUAL_FORMAT: "scene" }).VISUAL_FORMAT).toBe("scene");
  });
});

describe("routeLimits", () => {
  it("names a limit per route so a cheap route cannot spend an expensive one's budget", () => {
    expect(routeLimits(loadConfig({}))).toEqual({
      lesson: 10,
      question: 60,
      repair: 20,
      language: 5,
      restyle: 10,
      windowMs: 60_000,
    });
  });

  /**
   * The language switch is the tightest of the four, and that ordering is the point of having
   * four: it re-plans the rest of the class, so it costs a planner call plus a picture per
   * remaining step — nearly a whole lesson — while a question costs one call.
   */
  it("limits the language switch below every other route", () => {
    const limits = routeLimits(loadConfig({}));
    expect(limits.language).toBeLessThan(limits.lesson);
    expect(limits.language).toBeLessThan(limits.repair);
    expect(limits.language).toBeLessThan(limits.question);
    expect(limits.language).toBeLessThan(limits.restyle);
  });

  /**
   * A restyle is one call, like a repair, but a student asks for it by clicking while a repair
   * fires by itself — so it is the cheaper of the two to cap and the one a person can actually
   * hammer. Pinned because the ordering, not the number, is what protects the budget.
   */
  it("limits a restyle below a repair and takes it from the environment", () => {
    const limits = routeLimits(loadConfig({}));
    expect(limits.restyle).toBeLessThan(limits.repair);
    expect(routeLimits(loadConfig({ RESTYLE_RATE_LIMIT_PER_MIN: "4" })).restyle).toBe(4);
  });

  it("takes the language limit from the environment", () => {
    expect(routeLimits(loadConfig({ LANGUAGE_RATE_LIMIT_PER_MIN: "3" })).language).toBe(3);
  });
});
