import { describe, expect, it } from "vitest";
import { parseScene } from "../parser";
import { DRAWN_PRESETS } from "../presets/index";
import type { BoardPreset } from "../presets/types";
import type { Repair } from "../sceneGraph";
import { drawShape, drawsCommand, type DrawnNode, type RenderContext } from "./svg";

/**
 * Driven through the REAL parser rather than hand-built nodes wherever a realistic line exists.
 *
 * That choice is why slice 1 shipped correct: testing against §3.1's own worked example scenes found
 * four defects that count-and-shape assertions over fixtures could not, because a fixture encodes
 * what I believed the parser produced rather than what it does.
 */

const PRESETS = new Set(DRAWN_PRESETS.map((preset) => preset.id));
const LANGS = new Set(["en", "hi"]);

function parse(text: string) {
  return parseScene(
    { text, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
}

function context(repairs: Repair[] = []): RenderContext {
  return {
    doc: document,
    preset: DRAWN_PRESETS[0] as BoardPreset,
    floorUnits: 2,
    repairs,
  };
}

/**
 * Parses one line and renders its single node, returning the elements it produced.
 *
 * Flattened marks-then-label, which is the order `drawShape` appended before it began telling the
 * two apart — so every assertion below still reads the same positions it always did.
 */
function drawLine(line: string, repairs: Repair[] = []): SVGElement[] {
  const { doc } = parse(`S flat_vector en\n${line}`);
  const node = doc.entries.find((entry) => entry.entry === "node");
  expect(node, `"${line}" did not parse into a node`).toBeDefined();
  const drawn = drawShape(context(repairs), node as never);
  expect(drawn, `"${line}" drew nothing`).not.toBeNull();
  const { marks, label } = drawn as DrawnNode;
  return label === null ? [...marks] : [...marks, label];
}

describe("drawsCommand", () => {
  it.each(["box", "ell", "circ", "line", "poly", "path", "txt", "ico", "arr"])(
    "draws %s",
    (command) => {
      expect(drawsCommand(command)).toBe(true);
    },
  );

  it.each(["chart", "flow", "3d", "tex", "sim", "plot", "cap", "slider"])(
    "does not draw %s",
    (command) => {
      expect(drawsCommand(command)).toBe(false);
    },
  );
});

describe("shapes", () => {
  it("draws a box at its declared corner, per G18", () => {
    const [shape] = drawLine("box sugar 128 40 26 12");
    expect(shape?.tagName).toBe("rect");
    expect(shape?.getAttribute("x")).toBe("128");
    expect(shape?.getAttribute("y")).toBe("40");
    expect(shape?.getAttribute("width")).toBe("26");
    expect(shape?.getAttribute("height")).toBe("12");
  });

  it("draws a circ centred on its declared point", () => {
    const [shape] = drawLine("circ co2 22 70 6");
    expect(shape?.tagName).toBe("ellipse");
    expect(shape?.getAttribute("cx")).toBe("22");
    expect(shape?.getAttribute("cy")).toBe("70");
    expect(shape?.getAttribute("rx")).toBe("6");
    expect(shape?.getAttribute("ry")).toBe("6");
  });

  it("converts an ell's corner and extent into a centre and radii", () => {
    const [shape] = drawLine("ell pond 10 20 40 30");
    expect(shape?.getAttribute("cx")).toBe("30");
    expect(shape?.getAttribute("ry")).toBe("15");
  });

  it("draws a line as an open polyline and a poly as a closed polygon", () => {
    expect(drawLine("line axis 10 90 150 90")[0]?.tagName).toBe("polyline");
    expect(drawLine("poly roof 10 10 30 0 50 10")[0]?.tagName).toBe("polygon");
  });

  it("passes a path's d through", () => {
    const [shape] = drawLine('path curve "M 10 10 L 20 20"');
    expect(shape?.getAttribute("d")).toBe("M 10 10 L 20 20");
  });

  /** Chalk on slate: a filled shape would hide whatever §3.1's z-order put behind it. */
  it.each(["box a 1 2 3 4", "circ b 5 5 5", "poly c 0 0 1 1 2 2"])(
    "strokes %s, never fills",
    (line) => {
      const [shape] = drawLine(line);
      expect(shape?.getAttribute("fill")).toBe("none");
      expect(shape?.getAttribute("stroke-width")).toBe("var(--stroke-w)");
    },
  );

  /** The root owns stroke weight, so a restyle never touches an element (D2). */
  it("never writes a literal stroke width", () => {
    const [shape] = drawLine("box a 1 2 3 4");
    expect(shape?.getAttribute("stroke-width")).not.toMatch(/^[\d.]+/);
  });
});

describe("colour", () => {
  it("resolves a palette letter to its board variable", () => {
    const [shape] = drawLine("circ h2o 80 92 6 b");
    expect(shape?.getAttribute("stroke")).toBe("var(--accent-2)");
  });

  /** The defect fixed in 05b7829: an omitted label used to cost the shape its colour. */
  it("keeps the colour when the optional label is omitted", () => {
    expect(drawLine("circ c 10 10 5 b")[0]?.getAttribute("stroke")).toBe("var(--accent-2)");
  });

  it("defaults to chalk when no colour was declared", () => {
    expect(drawLine("box a 1 2 3 4")[0]?.getAttribute("stroke")).toBe("var(--chalk)");
  });

  it("resolves a preset extra through the preset", () => {
    expect(drawLine("box a 1 2 3 4 p")[0]?.getAttribute("stroke")).toBe("var(--accent-2)");
  });

  it("gives the mood letter a fallback so it paints before 4.5 defines it", () => {
    expect(drawLine("box a 1 2 3 4 m")[0]?.getAttribute("stroke")).toBe(
      "var(--accent-mood, var(--accent-1))",
    );
  });
});

describe("labels and the R4 floor", () => {
  /** The HIGH the plan review caught: these four commands have a label slot and NO size slot. */
  it.each([
    ['box b 10 10 20 20 "शर्करा"', "शर्करा"],
    ['circ c 20 20 10 "CO₂"', "CO₂"],
    ['ell e 10 10 20 20 "pond"', "pond"],
  ])("centres %s's label in the shape and sizes it from the root", (line, expected) => {
    const [, label] = drawLine(line);
    expect(label?.tagName).toBe("text");
    expect(label?.textContent).toBe(expected);
    expect(label?.getAttribute("font-size")).toBe("var(--label-size)");
    expect(label?.getAttribute("text-anchor")).toBe("middle");
  });

  it("puts a box label at the centre of the box, not its corner", () => {
    const [, label] = drawLine('box b 10 20 40 30 "x"');
    expect(label?.getAttribute("x")).toBe("30");
    expect(label?.getAttribute("y")).toBe("35");
  });

  it("emits no label element when the shape declared none", () => {
    expect(drawLine("box b 10 10 20 20")).toHaveLength(1);
  });

  /** `txt` sits AT its point, so it is anchored at the start rather than centred on it. */
  it("anchors free text at its declared point", () => {
    const [element] = drawLine('txt note 80 92 "Rain peaks in July" 5');
    expect(element?.getAttribute("text-anchor")).toBe("start");
    expect(element?.getAttribute("font-size")).toBe("5px");
  });

  it("raises a txt below the floor and reports one repair", () => {
    const repairs: Repair[] = [];
    const [element] = drawLine('txt t 10 10 "small" 1', repairs);
    expect(element?.getAttribute("font-size")).toBe("2px");
    expect(repairs).toHaveLength(1);
    expect(repairs[0]?.kind).toBe("clamped");
  });

  it("leaves a txt above the floor untouched and reports nothing", () => {
    const repairs: Repair[] = [];
    drawLine('txt t 10 10 "fine" 6', repairs);
    expect(repairs).toEqual([]);
  });

  /** A unitless font-size through var() is invalid CSS; jsdom would never show it. */
  it("writes every literal size with a px unit", () => {
    expect(drawLine('txt t 10 10 "x" 6')[0]?.getAttribute("font-size")).toBe("6px");
  });
});

describe("icons", () => {
  it("draws a stencil as one path placed by transform", () => {
    const [element] = drawLine("ico sun 22 18 sun 14");
    expect(element?.tagName).toBe("path");
    expect(element?.getAttribute("transform")).toBe("translate(22 18) scale(14)");
    expect(element?.getAttribute("d")?.length).toBeGreaterThan(20);
  });

  /** One `ico` is one element however many subpaths it needs, or the object cap would drift. */
  it("keeps a multi-subpath stencil to a single element", () => {
    expect(drawLine("ico s 10 10 gear 12")).toHaveLength(1);
  });

  /**
   * SVG `transform` scales the STROKE too, so the placement has to be divided back out.
   *
   * Without this, `ico leaf 80 58 leaf 40` painted its 0.5-unit outline at 20 units wide and §3.1's
   * own worked scene drew its leaf as a solid blob. The assertion that missed it for four slices
   * was `stroke-width === "var(--stroke-w)"` — the attribute was right and the picture was wrong,
   * which is why this pins the DIVISOR against the same number the transform carries. jsdom
   * resolves no `calc()`, so the painted result is `e2e/board.spec.ts`'s half.
   */
  it.each([
    ["ico sun 22 18 sun 14", 14],
    ["ico leaf 80 58 leaf 40", 40],
  ])("divides %s's stroke by its own scale", (line, scale) => {
    const [element] = drawLine(line);
    expect(element?.getAttribute("transform")).toContain(`scale(${scale})`);
    expect(element?.getAttribute("stroke-width")).toBe(`calc(var(--stroke-w) / ${scale})`);
  });

  /** The control: an un-scaled mark still reads the variable straight, or the restyle would break. */
  it("leaves an unscaled shape's stroke alone", () => {
    expect(drawLine("circ c 80 50 30")[0]?.getAttribute("stroke-width")).toBe("var(--stroke-w)");
  });

  it("draws an emoji glyph as centred text", () => {
    const [element] = drawLine("ico e 10 10 🌱 12");
    expect(element?.tagName).toBe("text");
    expect(element?.textContent).toBe("🌱");
    expect(element?.getAttribute("dominant-baseline")).toBe("central");
  });
});
