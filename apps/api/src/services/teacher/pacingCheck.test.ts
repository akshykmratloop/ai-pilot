import { PACING, type LessonStep } from "@aipilot/protocol";
import { describe, expect, it, vi } from "vitest";
import {
  PACING_MESSAGE,
  checkPlanPacing,
  checkStep,
  countWords,
  reportPacing,
} from "./pacingCheck";

/**
 * The point of the whole table, asserted first: the SAME step is fine for a sixth-former and too
 * much for a six-year-old. Before `paceBlock` every prompt handed both the same "2 to 5 sentences,
 * about 25 to 80 words", which is exactly what requirement D3 says must not happen — so a check
 * that did not distinguish them would measure nothing worth measuring.
 *
 * Every narration below is built from the table rather than written out, because a hand-written
 * paragraph pins the test to today's numbers and the plan says plainly that the listening check
 * (K12) is expected to change them.
 */

const step = (over: Partial<LessonStep> = {}): LessonStep => ({
  index: 1,
  title: "Leaf",
  narration: "",
  caption: "The leaf makes food",
  visualBrief: "Draw a leaf",
  visualKind: "svg",
  style: "flat_vector",
  labels: [],
  ...over,
});

/** `count` sentences of `each` words, so sentence count and word count move independently. */
const made = (count: number, each: number): string =>
  Array.from(
    { length: count },
    (_, s) => `${Array.from({ length: each }, (_, w) => `w${s}x${w}`).join(" ")}.`,
  ).join(" ");

/** One sentence of `count` words, for the word band on its own. */
const words = (count: number): string => made(1, count);

describe("countWords", () => {
  it("counts runs of non-whitespace", () => {
    expect(countWords("the leaf makes food")).toBe(4);
  });

  it("is not fooled by newlines, double spaces or a trailing space", () => {
    expect(countWords("  the\nleaf   makes\tfood ")).toBe(4);
  });

  it("counts nothing in an empty narration", () => {
    expect(countWords("   ")).toBe(0);
  });

  /** Hindi writes word boundaries with spaces, which is why whitespace is the right rule. */
  it("counts Devanagari words the same way", () => {
    expect(countWords("पत्ती भोजन बनाती है।")).toBe(4);
  });
});

describe("checkStep", () => {
  /**
   * 12 sentences of 6 words. `early` forbids more than 10 sentences and 40 words; `senior` asks
   * for up to 20 sentences and 60 to 95 words. Both dimensions flip on the same text.
   */
  it("flags an over-long step at early and passes the same step at senior", () => {
    const long = step({ narration: made(12, 6) });

    expect(checkStep(long, "early", "en").map((f) => f.problem)).toEqual([
      "sentences_over_cap",
      "words_over",
    ]);
    expect(checkStep(long, "senior", "en")).toEqual([]);
  });

  describe("sentences", () => {
    // 3 words each keeps every count in this block inside primary.en's 35-60 word band.
    const caps = PACING.primary.en;

    it("passes at exactly the ask", () => {
      expect(checkStep(step({ narration: made(caps.sentenceCap, 3) }), "primary", "en")).toEqual(
        [],
      );
    });

    /** Between the ask and the hard cap the prompt was stretched, not broken. */
    it("says over_ask one past the ask", () => {
      const over = step({ narration: made(caps.sentenceCap + 1, 3) });
      expect(checkStep(over, "primary", "en")).toEqual([
        {
          stepIndex: 1,
          problem: "sentences_over_ask",
          actual: caps.sentenceCap + 1,
          limit: caps.sentenceCap,
        },
      ]);
    });

    it("still only says over_ask at exactly the hard cap", () => {
      const at = step({ narration: made(caps.hardCap, 3) });
      expect(checkStep(at, "primary", "en").map((f) => f.problem)).toEqual(["sentences_over_ask"]);
    });

    /** One finding per count, never both of its bounds: over the cap is the thing to report. */
    it("says over_cap, and only that, one past the hard cap", () => {
      const over = step({ narration: made(caps.hardCap + 1, 3) });
      expect(checkStep(over, "primary", "en")).toEqual([
        {
          stepIndex: 1,
          problem: "sentences_over_cap",
          actual: caps.hardCap + 1,
          limit: caps.hardCap,
        },
      ]);
    });

    /** The voice breaks Hindi at the danda, so the check has to count it there. */
    it("counts Hindi sentences at the danda", () => {
      // 10 sentences of 3 words: over early.hi's hard cap of 9, inside its 20-34 word band.
      const hindi = step({
        narration: Array.from({ length: 10 }, () => "पत्ती भोजन बनाती।").join(" "),
      });
      expect(checkStep(hindi, "early", "hi").map((f) => f.problem)).toEqual(["sentences_over_cap"]);
    });
  });

  describe("words", () => {
    // middle.en asks for up to 16 sentences, so a single long sentence raises no sentence finding.
    const band = PACING.middle.en.stepWords;

    it("passes at both ends of the band", () => {
      expect(checkStep(step({ narration: words(band[0]) }), "middle", "en")).toEqual([]);
      expect(checkStep(step({ narration: words(band[1]) }), "middle", "en")).toEqual([]);
    });

    it("flags one word over the band", () => {
      expect(checkStep(step({ narration: words(band[1] + 1) }), "middle", "en")).toEqual([
        { stepIndex: 1, problem: "words_over", actual: band[1] + 1, limit: band[1] },
      ]);
    });

    /** A step too SHORT is a miss too: a four-word step teaches nothing and ends in silence. */
    it("flags one word under the band", () => {
      expect(checkStep(step({ narration: words(band[0] - 1) }), "middle", "en")).toEqual([
        { stepIndex: 1, problem: "words_under", actual: band[0] - 1, limit: band[0] },
      ]);
    });

    /** Hindi says the same idea in fewer, longer words, so its band is its own. */
    it("measures Hindi against the Hindi band", () => {
      const long = step({ narration: words(PACING.primary.en.stepWords[1]) });
      expect(checkStep(long, "primary", "en")).toEqual([]);
      expect(checkStep(long, "primary", "hi").map((f) => f.problem)).toEqual(["words_over"]);
    });
  });

  describe("new terms", () => {
    // early.en allows one new term, and 25 words is the bottom of its band.
    const narration = words(PACING.early.en.stepWords[0]);

    it("passes at the cap", () => {
      expect(checkStep(step({ narration, labels: ["chlorophyll"] }), "early", "en")).toEqual([]);
    });

    it("flags one term past the cap", () => {
      const two = step({ narration, labels: ["chlorophyll", "stoma"] });
      expect(checkStep(two, "early", "en")).toEqual([
        { stepIndex: 1, problem: "new_terms_over", actual: 2, limit: 1 },
      ]);
    });

    it("does not count a term the student has already met", () => {
      const two = step({ narration, labels: ["chlorophyll", "stoma"] });
      expect(checkStep(two, "early", "en", new Set(["stoma"]))).toEqual([]);
    });

    it("counts the same word written twice as one term", () => {
      expect(checkStep(step({ narration, labels: ["Stoma", "stoma "] }), "early", "en")).toEqual(
        [],
      );
    });

    it("ignores a blank label rather than counting it as an idea", () => {
      expect(checkStep(step({ narration, labels: ["leaf", "  "] }), "early", "en")).toEqual([]);
    });
  });
});

describe("checkPlanPacing", () => {
  const narration = words(PACING.early.en.stepWords[0]);

  it("treats a term named in an earlier step as already met", () => {
    const findings = checkPlanPacing(
      [
        { ...step({ narration, labels: ["leaf"] }), index: 0 },
        { ...step({ narration, labels: ["leaf", "root"] }), index: 1 },
      ],
      "early",
      "en",
    );
    expect(findings).toEqual([]);
  });

  /** A replanned class hands its steps over numbered from where the student was, not from zero. */
  it("walks in index order, not array order", () => {
    const out = [
      { ...step({ narration, labels: ["leaf", "root"] }), index: 1 },
      { ...step({ narration, labels: ["leaf"] }), index: 0 },
    ];
    // Read in array order, step 1 introduces two terms. Read in index order, only 'root' is new.
    expect(checkPlanPacing(out, "early", "en")).toEqual([]);
  });

  it("reports every step that misses, with its own index", () => {
    const findings = checkPlanPacing(
      [
        { ...step({ narration: made(40, 2) }), index: 0 },
        { ...step({ narration: made(40, 2) }), index: 1 },
      ],
      "early",
      "en",
    );
    expect(findings.map((f) => f.stepIndex)).toEqual([0, 0, 1, 1]);
  });

  it("finds nothing in a plan with no steps", () => {
    expect(checkPlanPacing([], "primary", "en")).toEqual([]);
  });
});

describe("reportPacing", () => {
  it("logs one record for the whole plan, not one per finding", () => {
    const log = { warn: vi.fn() };
    const steps = [
      { ...step({ narration: made(40, 2) }), index: 0 },
      { ...step({ narration: made(40, 2) }), index: 1 },
    ];

    const findings = reportPacing(log, steps, "early", "en");

    expect(findings).toHaveLength(4);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn).toHaveBeenCalledWith({ level: "early", lang: "en", findings }, PACING_MESSAGE);
  });

  it("says nothing when every step kept to its budget", () => {
    const log = { warn: vi.fn() };
    const narration = words(PACING.primary.en.stepWords[0]);

    expect(reportPacing(log, [step({ narration })], "primary", "en")).toEqual([]);
    expect(log.warn).not.toHaveBeenCalled();
  });
});
