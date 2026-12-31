import { describe, expect, it } from "vitest";
import { loadConfig, routeLimits } from "./config";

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
  ])("rejects invalid %s=%s", (key, value) => {
    expect(() => loadConfig({ [key]: value })).toThrow();
  });

  it("keeps the retired events off unless they are asked for by name", () => {
    expect(loadConfig({}).EVENTS_LEGACY).toBe("off");
    expect(loadConfig({ EVENTS_LEGACY: "on" }).EVENTS_LEGACY).toBe("on");
  });
});

describe("routeLimits", () => {
  it("names a limit per route so a cheap route cannot spend an expensive one's budget", () => {
    expect(routeLimits(loadConfig({}))).toEqual({
      lesson: 10,
      question: 60,
      repair: 20,
      windowMs: 60_000,
    });
  });
});
