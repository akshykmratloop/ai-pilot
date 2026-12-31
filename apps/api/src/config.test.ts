import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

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
  ])("rejects invalid %s=%s", (key, value) => {
    expect(() => loadConfig({ [key]: value })).toThrow();
  });
});
