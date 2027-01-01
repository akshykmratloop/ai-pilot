// @vitest-environment node
import { strings } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import {
  ApiError,
  NetworkError,
  StreamProtocolError,
  errorCodeFor,
  userMessageFor,
} from "./errors";

/** The copy is an argument now; these assertions read the English dictionary. */
const COPY = strings("en").classroom;

describe("errorCodeFor", () => {
  it.each([
    [400, "invalid_request"],
    [404, "lesson_not_found"],
    [429, "rate_limited"],
    [503, "provider_unavailable"],
    [502, "upstream_error"],
    [500, "upstream_error"],
    [418, "internal_error"],
  ] as const)("maps HTTP %i to %s", (status, code) => {
    expect(errorCodeFor(new ApiError(status, { status }))).toBe(code);
  });

  it("maps network failures to provider_unavailable", () => {
    expect(errorCodeFor(new NetworkError("offline"))).toBe("provider_unavailable");
  });

  it("maps unknown errors to internal_error", () => {
    expect(errorCodeFor(new StreamProtocolError("bad frame"))).toBe("internal_error");
    expect(errorCodeFor("boom")).toBe("internal_error");
  });
});

describe("userMessageFor", () => {
  it("never leaks raw server detail", () => {
    const message = userMessageFor(new ApiError(500, { detail: "stack trace at line 12" }), COPY);
    expect(message).not.toContain("stack trace");
  });

  it("mentions the retry delay on 429", () => {
    expect(userMessageFor(new ApiError(429, { status: 429 }, 12), COPY)).toContain("12 seconds");
    expect(userMessageFor(new ApiError(429, { status: 429 }), COPY)).toContain("a moment");
  });

  it("covers network, 400, 404 and 503", () => {
    expect(userMessageFor(new NetworkError("x"), COPY)).toMatch(/internet/i);
    expect(userMessageFor(new ApiError(400, {}), COPY)).toMatch(/valid/i);
    expect(userMessageFor(new ApiError(404, {}), COPY)).toMatch(/lesson/i);
    expect(userMessageFor(new ApiError(503, {}), COPY)).toMatch(/unavailable/i);
  });

  it("falls back to a generic message", () => {
    expect(userMessageFor(new Error("x"), COPY)).toBe("Something went wrong. Try again.");
  });
});
