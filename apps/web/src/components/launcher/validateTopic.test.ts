// @vitest-environment node
import { strings } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { buildClassroomHref } from "./classroomHref";
import { topicMessages, validateTopic } from "./validateTopic";

/** The copy is an argument now. English is what these assertions read; Hindi is 4a's to drive. */
const COPY = strings("en").launcher;
const MESSAGES = topicMessages(COPY);

describe("validateTopic", () => {
  it("accepts the boundaries after cleaning", () => {
    expect(validateTopic("ab", "early", COPY)).toEqual({ ok: true, topic: "ab", level: "early" });
    const max = "y".repeat(200);
    expect(validateTopic(max, "senior", COPY)).toEqual({ ok: true, topic: max, level: "senior" });
  });

  it("flags too short, too long and empty input", () => {
    expect(validateTopic("a", "primary", COPY)).toEqual({ ok: false, message: MESSAGES.tooShort });
    expect(validateTopic("", "primary", COPY)).toEqual({ ok: false, message: MESSAGES.tooShort });
    expect(validateTopic("   ", "primary", COPY)).toEqual({
      ok: false,
      message: MESSAGES.tooShort,
    });
    expect(validateTopic("z".repeat(201), "primary", COPY)).toEqual({
      ok: false,
      message: MESSAGES.tooLong,
    });
    expect(validateTopic("\u200B\uFEFF\u00AD", "primary", COPY)).toEqual({
      ok: false,
      message: MESSAGES.nothingVisible,
    });
  });

  // Angle brackets are how a student writes a comparison, so a topic keeps them. They are
  // neutralised at the prompt boundary and rendered as text by React.
  it("keeps bracket text in an otherwise valid topic", () => {
    expect(validateTopic("What is a <i>fraction</i>?", "middle", COPY)).toEqual({
      ok: true,
      topic: "What is a <i>fraction</i>?",
      level: "middle",
    });
    expect(validateTopic("Why is 5 < 10 और 20 > 15?", "middle", COPY)).toEqual({
      ok: true,
      topic: "Why is 5 < 10 और 20 > 15?",
      level: "middle",
    });
  });

  it("still trims and cleans invisible characters out of a valid topic", () => {
    const result = validateTopic("  What\u0007 is\u200B a   fraction? ", "middle", COPY);
    expect(result).toEqual({ ok: true, topic: "What is a fraction?", level: "middle" });
  });
});

describe("buildClassroomHref", () => {
  /** `/`, not `/classroom`: the classroom is a screen of the single route (§3.11). */
  it("encodes the topic, level, language and style into the room route", () => {
    expect(buildClassroomHref("How does a black hole bend light?", "middle", "en", "auto")).toBe(
      "/?topic=How%20does%20a%20black%20hole%20bend%20light%3F&level=middle&lang=en&style=auto",
    );
    expect(buildClassroomHref("a&b=c", "early", "en", "auto")).toBe(
      "/?topic=a%26b%3Dc&level=early&lang=en&style=auto",
    );
  });

  /** A shared link must reopen in the language it was shared in, whatever the reader picked. */
  it("carries a Hindi lesson's language", () => {
    expect(buildClassroomHref("प्रकाश संश्लेषण", "primary", "hi", "auto")).toContain("&lang=hi");
  });

  /** And the style, for the same reason: a link to a doodled class should reopen doodled. */
  it("carries an explicitly chosen style", () => {
    expect(buildClassroomHref("Leaves", "primary", "en", "doodle")).toContain("&style=doodle");
  });
});
