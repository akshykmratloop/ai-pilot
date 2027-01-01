import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CaptionWords } from "./CaptionWords";

afterEach(cleanup);

/**
 * The word-level caption (requirement D5, tier A and B).
 *
 * Two properties carry the whole component: the sentence a reader sees is byte-for-byte the
 * sentence that was given, and exactly one word is marked. Everything else — which word, and how
 * it is found — belongs to `wordClock` and `useCaptionTrack`, which are tested on their own.
 */

function spans(container: HTMLElement): HTMLSpanElement[] {
  return Array.from(container.querySelectorAll("span"));
}

/** The words drawn as "being said right now". More than one would be a bug, not a style choice. */
function marked(container: HTMLElement): string[] {
  return spans(container)
    .filter((span) => span.className.includes("font-semibold"))
    .map((span) => span.textContent ?? "");
}

describe("CaptionWords", () => {
  it("renders the sentence unchanged, spacing and all", () => {
    const sentence = "Water boils at one hundred degrees";
    const { container } = render(<CaptionWords sentence={sentence} activeWord={0} />);
    expect(container.textContent).toBe(sentence);
  });

  it("marks exactly the word being spoken", () => {
    const { container } = render(
      <CaptionWords sentence="Water boils at one hundred degrees" activeWord={2} />,
    );
    expect(marked(container)).toEqual(["at"]);
  });

  it("marks nothing when there is no word timing", () => {
    const { container } = render(
      <CaptionWords sentence="Water boils at one hundred degrees" activeWord={null} />,
    );
    expect(marked(container)).toEqual([]);
    expect(spans(container)).toHaveLength(6);
  });

  it("marks nothing when the index has run past the end", () => {
    const { container } = render(<CaptionWords sentence="Two words" activeWord={99} />);
    expect(marked(container)).toEqual([]);
  });

  /**
   * Counting WORDS, not tokens. The split keeps separators so the spacing survives, which means
   * every other token is whitespace; an index that counted tokens would mark the wrong word from
   * the second word onwards, and double spaces or a newline would make it worse.
   */
  it("counts words rather than tokens across runs of whitespace", () => {
    const { container } = render(<CaptionWords sentence={"one  two\nthree"} activeWord={2} />);
    expect(marked(container)).toEqual(["three"]);
    expect(container.textContent).toBe("one  two\nthree");
  });

  it("splits Devanagari on whitespace like any other script", () => {
    const { container } = render(<CaptionWords sentence="सूरज की रोशनी" activeWord={1} />);
    expect(marked(container)).toEqual(["की"]);
    expect(container.textContent).toBe("सूरज की रोशनी");
  });

  it("renders nothing for an empty sentence", () => {
    const { container } = render(<CaptionWords sentence="" activeWord={0} />);
    expect(spans(container)).toHaveLength(0);
    expect(container.textContent).toBe("");
  });

  it("stresses the words the lesson marked", () => {
    const { container } = render(
      <CaptionWords sentence="Chlorophyll catches the light" activeWord={3} emphasis={[0]} />,
    );
    const [first] = spans(container);
    expect(first).toHaveTextContent("Chlorophyll");
    expect(first?.className).toContain("text-accent-1");
    expect(first?.className).toContain("font-semibold");
  });

  /**
   * Where Aria is now matters more than what the lesson wanted stressed, so the bright chalk wins
   * the colour — but the weight stays, or the stress would vanish as she passed over it.
   */
  it("keeps the spoken word bright when it is also stressed", () => {
    const { container } = render(
      <CaptionWords sentence="Chlorophyll catches the light" activeWord={0} emphasis={[0]} />,
    );
    const [first] = spans(container);
    expect(first?.className).toContain("text-chalk");
    expect(first?.className).not.toContain("text-accent-1");
    expect(first?.className).toContain("font-semibold");
  });

  /**
   * The mark is colour and weight, and the word still advances under reduced motion, because which
   * word is being said is information. Only the fade between words goes.
   */
  it("drops the colour transition under reduced motion", () => {
    const { container } = render(<CaptionWords sentence="Two words" activeWord={0} />);
    spans(container).forEach((span) => {
      expect(span.className).toContain("transition-colors");
      expect(span.className).toContain("motion-reduce:transition-none");
    });
  });
});
