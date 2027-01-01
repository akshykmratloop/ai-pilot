// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAX_PAUSE_MS, parseNarration, stepScript, wordIndexOf } from "./narrationScript";

/**
 * Narration markers (requirement D6, and the `[[pause:]]`/`[[em:]]` half of task 1.10).
 *
 * Two properties carry the module, and both are safety rather than polish: **no marker ever
 * reaches the synthesiser**, and **no marker ever fires at a guessed position**. The input is model
 * output, so the awkward cases are adversarial rather than hypothetical.
 */

const PACE = { gapMs: 520, thinkMs: 3_000 } as const;

/** Every sentence's pause, which is the sequencer's gap after it. */
function pausesOf(narration: string, lang: "en" | "hi" = "en"): number[] {
  return stepScript(narration, lang, PACE).sentences.map((s) => s.pauseAfterMs);
}

function textsOf(narration: string, lang: "en" | "hi" = "en"): string[] {
  return stepScript(narration, lang, PACE).sentences.map((s) => s.text);
}

describe("parseNarration", () => {
  /** `em` carries the word itself, so it leaves the word behind; the other two leave nothing. */
  it("removes every marker, keeping the word an `em` carries", () => {
    const { text } = parseNarration("Light hits the [[em:leaf]] and[[pause:700]] sugar forms.");
    expect(text).toBe("Light hits the leaf and sugar forms.");
  });

  it("leaves a malformed marker alone rather than half-stripping it", () => {
    const written = "A bracket [[pause: and [[em]] and [[zoom:leaf]] stay as text.";
    const { text, marks } = parseNarration(written);
    expect(text).toBe(written);
    expect(marks).toHaveLength(0);
  });

  it("attaches each marker to the word written before it", () => {
    const { marks } = parseNarration("The leaf[[cue:leaf@leaf]] is green.");
    expect(marks[0]).toMatchObject({ kind: "cue", name: "leaf", anchor: "leaf" });
  });

  it("records that a marker opening the narration has nothing to attach to", () => {
    const { marks } = parseNarration("[[pause:500]] Then we begin.");
    expect(marks[0]?.anchor).toBeNull();
  });
});

describe("wordIndexOf", () => {
  it("finds a word regardless of the punctuation on either side", () => {
    expect(wordIndexOf("Here is the idea.", "idea")).toBe(3);
    expect(wordIndexOf("Here is the idea.", "idea.")).toBe(3);
  });

  it("is script-neutral, because a word boundary is not", () => {
    expect(wordIndexOf("सूरज की रोशनी पत्ती पर पड़ती है।", "रोशनी")).toBe(2);
  });

  it("returns null rather than a near miss", () => {
    expect(wordIndexOf("Here is the idea.", "ideas")).toBeNull();
    expect(wordIndexOf("Here is the idea.", ".")).toBeNull();
  });
});

describe("stepScript", () => {
  it("never lets a marker reach the synthesiser", () => {
    const texts = textsOf("[[em:Chlorophyll]] catches light.[[pause:900]] Then sugar.");
    expect(texts.join(" ")).not.toMatch(/\[\[|]]|pause|em:/);
    expect(texts).toEqual(["Chlorophyll catches light.", "Then sugar."]);
  });

  it("raises the gap after the sentence a pause is marked in", () => {
    expect(pausesOf("First we look.[[pause:1200]] Then we see.")).toEqual([1_200, 520]);
  });

  /** The table is a child's reading speed: a marker may lengthen a gap, never shorten it. */
  it("treats a marked pause as a floor under the level's own gap", () => {
    expect(pausesOf("First we look.[[pause:200]] Then we see.")).toEqual([520, 520]);
    expect(pausesOf("What do you think?[[pause:800]] Here is why.")).toEqual([3_000, 520]);
  });

  it("clamps a pause that would stall the lesson", () => {
    expect(pausesOf("First we look.[[pause:999999]] Then we see.")).toEqual([MAX_PAUSE_MS, 520]);
  });

  it("marks the emphasised word, by index in its own sentence", () => {
    const script = stepScript("Light hits it. The [[em:leaf]] is green.", "en", PACE);
    expect(script.sentences[1]?.text).toBe("The leaf is green.");
    expect(script.emphasis).toEqual([[], [1]]);
  });

  /** The words stay in the narration either way; what a phrase loses is only the stress. */
  it("keeps a phrase in the text but does not stress it", () => {
    const script = stepScript("We study [[em:plant biology]] next.", "en", PACE);
    expect(script.sentences[0]?.text).toBe("We study plant biology next.");
    expect(script.emphasis).toEqual([[]]);
    expect(script.dropped[0]?.reason).toBe("anchor is more than one word");
  });

  it("resolves a word-anchored cue to a sentence and a word", () => {
    const script = stepScript("Now watch the leaf[[cue:zoom_leaf@leaf]] closely.", "en", PACE);
    expect(script.cues).toEqual([{ name: "zoom_leaf", sentence: 0, word: 3 }]);
  });

  /**
   * The rule that makes the anchors literal tokens rather than offsets. Hindi narration is rewritten
   * word for word by the spoken form, so a marker anchored to something the transform consumed has
   * no position left — and a cue fired at the wrong word moves the board under a different sentence.
   */
  it("drops a marker whose anchor the spoken form consumed, with its reason", () => {
    const script = stepScript("यह [[em:340]] सेंटीमीटर है।", "hi", PACE);
    expect(script.sentences[0]?.text).not.toContain("340");
    expect(script.emphasis).toEqual([[]]);
    expect(script.dropped).toEqual([
      { marker: "[[em:340]]", reason: "the spoken sentence has no such word" },
    ]);
  });

  it("drops a pause that is not a usable number, and still removes it", () => {
    const script = stepScript("First we look.[[pause:soon]] Then we see.", "en", PACE);
    expect(script.sentences.map((s) => s.text)).toEqual(["First we look.", "Then we see."]);
    expect(script.dropped[0]?.reason).toBe("pause is not a number");
  });

  it("drops a cue whose name is not an id", () => {
    const script = stepScript("Watch the leaf[[cue:Zoom Leaf@leaf]] now.", "en", PACE);
    expect(script.cues).toEqual([]);
    expect(script.dropped[0]?.reason).toBe("cue name is not an id");
  });

  it("drops a cue with no word anchor, rather than guessing the sentence", () => {
    const script = stepScript("Watch the leaf[[cue:zoom_leaf]] now.", "en", PACE);
    expect(script.cues).toEqual([]);
    expect(script.dropped[0]?.reason).toBe("marker has no word to attach to");
  });

  it("drops a marker that opened the narration", () => {
    const script = stepScript("[[pause:700]] We begin here.", "en", PACE);
    expect(script.dropped[0]?.reason).toBe("marker has no word to attach to");
  });

  it("leaves a step with no markers exactly as the sequencer had it", () => {
    const script = stepScript("First we look. Then we see. What do you think?", "en", PACE);
    expect(script.sentences).toEqual([
      { text: "First we look.", pauseAfterMs: 520 },
      { text: "Then we see.", pauseAfterMs: 520 },
      { text: "What do you think?", pauseAfterMs: 3_000 },
    ]);
    expect(script.dropped).toEqual([]);
  });
});
