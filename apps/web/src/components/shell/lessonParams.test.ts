import { describe, expect, it } from "vitest";
import { parseLessonParams } from "./lessonParams";

/**
 * Before the single route, `/` accepted no params and therefore validated nothing — only
 * `/classroom` ran the schema. Now that a hand-typed `/?topic=…&level=…` starts a lesson, `/` has to
 * reject bad input the same way, and fall back to the launcher rather than throwing.
 */
describe("parseLessonParams", () => {
  it("returns null for a plain visit, so the launcher shows", () => {
    expect(parseLessonParams({})).toBeNull();
  });

  it("accepts a valid request", () => {
    expect(parseLessonParams({ topic: "Why do we have seasons?", level: "senior" })).toEqual({
      topic: "Why do we have seasons?",
      level: "senior",
    });
  });

  it("defaults the level when only a topic is given", () => {
    expect(parseLessonParams({ topic: "How do magnets work?" })?.level).toBe("primary");
  });

  /** The case that would otherwise 500 or start a lesson on unvalidated input. */
  it("falls back to the launcher for an invalid level rather than throwing", () => {
    expect(parseLessonParams({ topic: "Anything", level: "bogus" })).toBeNull();
  });

  it("falls back to the launcher for a topic that fails its bounds", () => {
    expect(parseLessonParams({ topic: "" })).toBeNull();
    expect(parseLessonParams({ topic: "x".repeat(201) })).toBeNull();
  });

  /** Next gives a repeated param as an array; take the first rather than stringifying the array. */
  it("takes the first value when a param is repeated", () => {
    expect(
      parseLessonParams({ topic: ["First topic", "Second"], level: ["middle", "early"] }),
    ).toEqual({ topic: "First topic", level: "middle" });
  });

  it("sanitizes the topic the same way the API will", () => {
    expect(parseLessonParams({ topic: "  How do​ plants   make food?  " })?.topic).toBe(
      "How do plants make food?",
    );
  });
});
