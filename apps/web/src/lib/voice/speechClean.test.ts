// @vitest-environment node
import { describe, it, expect } from "vitest";
import { cleanForSpeech } from "./speechClean";

describe("cleanForSpeech", () => {
  it("strips bold/italic/code marks", () => {
    expect(cleanForSpeech("This is **bold** and __under__ and `code` ok")).toBe(
      "This is bold and under and code ok",
    );
  });

  it("removes code fences", () => {
    expect(cleanForSpeech("```py\nx = 1\n```")).toBe("py x = 1");
  });

  it("strips list markers at line start", () => {
    expect(cleanForSpeech("- item")).toBe("item");
    expect(cleanForSpeech("* item")).toBe("item");
    expect(cleanForSpeech("1. item")).toBe("item");
    expect(cleanForSpeech("12. item")).toBe("item");
    expect(cleanForSpeech("# Title")).toBe("Title");
    expect(cleanForSpeech("### Deep title")).toBe("Deep title");
    expect(cleanForSpeech("  - indented")).toBe("indented");
  });

  it("preserves non-marker punctuation", () => {
    expect(cleanForSpeech("-5 degrees")).toBe("-5 degrees");
    expect(cleanForSpeech("It is 2.5 km away")).toBe("It is 2.5 km away");
    expect(cleanForSpeech("a - b")).toBe("a - b");
    expect(cleanForSpeech("2 * 3 is 6")).toBe("2 * 3 is 6");
    expect(cleanForSpeech("wait 1. then go")).toBe("wait 1. then go");
    expect(cleanForSpeech("#hashtag stays")).toBe("#hashtag stays");
  });

  it("converts markdown links to labels", () => {
    expect(cleanForSpeech("See [the docs](https://x.example/a?b=1) now")).toBe("See the docs now");
  });

  it("removes bare URLs", () => {
    expect(cleanForSpeech("visit https://example.com/path?q=1 today")).toBe("visit today");
  });

  it("collapses whitespace", () => {
    expect(cleanForSpeech("a   b\t\tc\n\n\nd")).toBe("a b c d");
  });

  it("handles multiple transformations", () => {
    const input = "Hello **world**, list:\n- one\n- two\n1. three\nhttps://x.y -5 and 2.5";
    const output = cleanForSpeech(input);
    expect(output).toBe("Hello world, list: one two three -5 and 2.5");
  });

  it("preserves sentence punctuation", () => {
    expect(cleanForSpeech("First sentence. Second sentence!")).toBe(
      "First sentence. Second sentence!",
    );
  });

  it("removes emoji", () => {
    // 😀 is emoji, should be removed
    expect(cleanForSpeech("hello 😀 world")).toBe("hello world");
  });

  it("strips HTML tags", () => {
    expect(cleanForSpeech("hello <b>world</b>")).toBe("hello world");
  });

  it("handles edge cases", () => {
    expect(cleanForSpeech("")).toBe("");
    expect(cleanForSpeech("   ")).toBe("");
    expect(cleanForSpeech("text with no changes")).toBe("text with no changes");
  });
});
