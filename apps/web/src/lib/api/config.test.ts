// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DEFAULT_API_URL, apiUrl, resolveApiUrl } from "./config";

describe("resolveApiUrl", () => {
  it("falls back to the development default when unset or blank", () => {
    expect(resolveApiUrl(undefined)).toBe(DEFAULT_API_URL);
    expect(resolveApiUrl("   ")).toBe(DEFAULT_API_URL);
  });

  it("strips trailing slashes", () => {
    expect(resolveApiUrl("https://api.example.com//")).toBe("https://api.example.com");
  });

  it.each(["not a url", "ftp://example.com", "javascript:alert(1)"])("rejects %s", (value) => {
    expect(() => resolveApiUrl(value)).toThrow(/Invalid NEXT_PUBLIC_API_URL/);
  });
});

describe("apiUrl", () => {
  it("joins the base and a path with exactly one slash", () => {
    expect(apiUrl("/v1/lessons")).toBe(`${DEFAULT_API_URL}/v1/lessons`);
    expect(apiUrl("v1/lessons")).toBe(`${DEFAULT_API_URL}/v1/lessons`);
  });
});
