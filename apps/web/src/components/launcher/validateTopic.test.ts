import { describe, expect, it } from "vitest";
import { buildClassroomHref } from "./classroomHref";
import { TOPIC_MESSAGES, validateTopic } from "./validateTopic";

describe("validateTopic", () => {
  it("accepts the boundaries after cleaning", () => {
    expect(validateTopic("ab", "early")).toEqual({ ok: true, topic: "ab", level: "early" });
    const max = "y".repeat(200);
    expect(validateTopic(max, "senior")).toEqual({ ok: true, topic: max, level: "senior" });
  });

  it("flags too short, too long, empty and markup-only input", () => {
    expect(validateTopic("a", "primary")).toEqual({ ok: false, message: TOPIC_MESSAGES.tooShort });
    expect(validateTopic("", "primary")).toEqual({ ok: false, message: TOPIC_MESSAGES.tooShort });
    expect(validateTopic("   ", "primary")).toEqual({
      ok: false,
      message: TOPIC_MESSAGES.tooShort,
    });
    expect(validateTopic("z".repeat(201), "primary")).toEqual({
      ok: false,
      message: TOPIC_MESSAGES.tooLong,
    });
    expect(validateTopic("<b></b>", "primary")).toEqual({
      ok: false,
      message: TOPIC_MESSAGES.onlyMarkup,
    });
  });

  it("strips tags and control characters from an otherwise valid topic", () => {
    const result = validateTopic("What is a <i>fraction</i>?", "middle");
    expect(result).toEqual({ ok: true, topic: "What is a fraction?", level: "middle" });
  });
});

describe("buildClassroomHref", () => {
  it("encodes the topic and level into the classroom route", () => {
    expect(buildClassroomHref("How does a black hole bend light?", "middle")).toBe(
      "/classroom?topic=How%20does%20a%20black%20hole%20bend%20light%3F&level=middle",
    );
    expect(buildClassroomHref("a&b=c", "early")).toBe("/classroom?topic=a%26b%3Dc&level=early");
  });
});
