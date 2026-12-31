import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("applies defaults", () => {
    const config = loadConfig({});
    expect(config.PORT).toBe(4000);
    expect(config.LLM_PROVIDER).toBe("anthropic");
    expect(config.RATE_LIMIT_PER_MIN).toBe(20);
  });

  it("coerces numeric strings", () => {
    expect(loadConfig({ PORT: "5050" }).PORT).toBe(5050);
  });

  it.each([
    ["PORT", "0"],
    ["PORT", "70000"],
    ["WEB_ORIGIN", "not-a-url"],
    ["LOG_LEVEL", "loud"],
  ])("rejects invalid %s=%s", (key, value) => {
    expect(() => loadConfig({ [key]: value })).toThrow();
  });
});
