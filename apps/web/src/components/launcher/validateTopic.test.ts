import { describe, expect, it } from "vitest";
import { buildClassroomHref } from "./classroomHref";
import { TOPIC_MESSAGES, validateTopic } from "./validateTopic";

describe("validateTopic", () => {
  it("accepts the boundaries after cleaning", () => {
    expect(validateTopic("ab", "early")).toEqual({ ok: true, topic: "ab", level: "early" });
    const max = "y".repeat(200);
    expect(validateTopic(max, "senior")).toEqual({ ok: true, topic: max, level: "senior" });
  });

  it("flags too short, too long and empty input", () => {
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
    expect(validateTopic("\u200B\uFEFF\u00AD", "primary")).toEqual({
      ok: false,
      message: TOPIC_MESSAGES.nothingVisible,
    });
  });

  // Angle brackets are how a student writes a comparison, so a topic keeps them. They are
  // neutralised at the prompt boundary and rendered as text by React.
  it("keeps bracket text in an otherwise valid topic", () => {
    expect(validateTopic("What is a <i>fraction</i>?", "middle")).toEqual({
      ok: true,
      topic: "What is a <i>fraction</i>?",
      level: "middle",
    });
    expect(validateTopic("Why is 5 < 10 और 20 > 15?", "middle")).toEqual({
      ok: true,
      topic: "Why is 5 < 10 और 20 > 15?",
      level: "middle",
    });
  });

  it("still trims and cleans invisible characters out of a valid topic", () => {
    const result = validateTopic("  What\u0007 is\u200B a   fraction? ", "middle");
    expect(result).toEqual({ ok: true, topic: "What is a fraction?", level: "middle" });
  });
});

describe("buildClassroomHref", () => {
  /** `/`, not `/classroom`: the classroom is a screen of the single route (§3.11). */
  it("encodes the topic and level into the room route", () => {
    expect(buildClassroomHref("How does a black hole bend light?", "middle")).toBe(
      "/?topic=How%20does%20a%20black%20hole%20bend%20light%3F&level=middle",
    );
    expect(buildClassroomHref("a&b=c", "early")).toBe("/?topic=a%26b%3Dc&level=early");
  });
});
