import { describe, expect, it } from "vitest";
import { parseScene } from "../parser";
import { DRAWN_PRESETS } from "../presets/index";
import { render } from "../render";

/**
 * `arr` end to end, through the full two-pass render.
 *
 * Split from `svg.test.ts` for the 200-line cap, and it is the right seam: an arrow is the one
 * command that cannot be tested from a single line, because both its ends are resolved from the
 * geometry every OTHER command in the document declared.
 */

const PRESETS = new Set(DRAWN_PRESETS.map((preset) => preset.id));
const LANGS = new Set(["en", "hi"]);

function parse(text: string) {
  return parseScene(
    { text, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
}

describe("arrows, through the full two-pass render", () => {
  function arrowsOf(text: string) {
    const { doc } = parse(text);
    const { root, unrendered } = render(document, doc, { preset: "flat_vector" });
    return {
      lines: [...root.querySelectorAll("line")],
      heads: [...root.querySelectorAll("polygon")],
      unrendered,
    };
  }

  it("anchors an arrow on both shapes' borders, not their centres", () => {
    const { lines } = arrowsOf("S flat_vector en\ncirc a 20 50 10\ncirc b 80 50 10\narr l1 a b");
    const shaft = lines[0];
    expect(shaft?.getAttribute("x1")).toBe("30");
    expect(shaft?.getAttribute("x2")).toBe("70");
  });

  it("draws the head as a polygon, since a marker would need an id", () => {
    const { heads } = arrowsOf("S flat_vector en\ncirc a 20 50 10\ncirc b 80 50 10\narr l1 a b");
    expect(heads).toHaveLength(1);
    expect(heads[0]?.getAttribute("points")?.split(" ")).toHaveLength(3);
    expect(heads[0]?.getAttribute("fill")).toBe("var(--chalk)");
  });

  /** G12: an arrow may name a target the document declares later. */
  it("resolves a forward reference", () => {
    const { lines, unrendered } = arrowsOf(
      "S flat_vector en\narr l1 a b\ncirc a 20 50 10\ncirc b 80 50 10",
    );
    expect(unrendered).toEqual([]);
    expect(lines[0]?.getAttribute("x1")).toBe("30");
  });

  it("accepts a bare x,y anchor", () => {
    const { lines, unrendered } = arrowsOf("S flat_vector en\ncirc a 20 50 10\narr l1 10,20 a");
    expect(unrendered).toEqual([]);
    expect(lines[0]?.getAttribute("x1")).toBe("10");
  });

  it("falls back to the canvas centre for an id that never appears, and says so", () => {
    const { lines, unrendered } = arrowsOf("S flat_vector en\ncirc a 20 50 10\narr l1 a ghost");
    expect(unrendered).toEqual([{ line: 3, command: "arr", reason: "unknown_anchor" }]);
    expect(lines[0]?.getAttribute("x2")).toBe("80");
  });

  it("offsets an arrow label off the shaft", () => {
    const { root } = (() => {
      const { doc } = parse('S flat_vector en\ncirc a 20 50 10\ncirc b 80 50 10\narr l1 a b "सूरज"');
      return render(document, doc, { preset: "flat_vector" });
    })();
    const label = root.querySelector("text");
    expect(label?.textContent).toBe("सूरज");
    expect(Number(label?.getAttribute("y"))).toBeLessThan(50);
  });
});
