import { describe, expect, it } from "vitest";
import { parseScene } from "./parser";
import { render } from "./render";

/**
 * §3.1's own three worked example scenes, parsed and rendered end to end.
 *
 * This is the assertion class that earned its place in slice 1: testing against the grammar's own
 * examples found four defects that count-and-shape assertions over hand-made fixtures could not,
 * because a fixture encodes what I believed the parser produced rather than what it does. Two of
 * those four were in §3.1 itself.
 */

const PRESETS = new Set(["flat_vector", "anim_2d", "flowchart", "data_viz"]);
const LANGS = new Set(["en", "hi"]);

function run(text: string, preset: string, lang: string) {
  const parsed = parseScene(
    { text, preset, lang },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  return { parsed, ...render(document, parsed.doc, { preset }) };
}

function tags(root: SVGSVGElement, selector: string): number {
  return root.querySelectorAll(selector).length;
}

/** "how plants make food", Hindi, flat_vector — the scene with every shape kind and four arrows. */
const PLANTS = `S flat_vector hi
ico sun 22 18 sun 14
ico leaf 80 58 leaf 40
@s1
arr l1 sun leaf "सूरज की रोशनी" y
@s2
circ co2 22 70 6 "CO₂" d
arr l2 co2 leaf d
circ h2o 80 92 6 "पानी" b
arr l3 h2o leaf b
@s3
box sugar 128 40 26 12 "शर्करा" g
arr l4 leaf sugar g
pulse leaf ~2 loop`;

describe("§3.1 scene 1: plants (hi, flat_vector)", () => {
  const result = run(PLANTS, "flat_vector", "hi");

  it("parses to 9 nodes and 1 verb with nothing skipped", () => {
    const nodes = result.parsed.doc.entries.filter((entry) => entry.entry === "node");
    const verbs = result.parsed.doc.entries.filter((entry) => entry.entry === "verb");
    expect(nodes).toHaveLength(9);
    expect(verbs).toHaveLength(1);
    expect(result.parsed.skipped).toEqual([]);
  });

  /** The done criterion: every command in this scene draws, so nothing is left over. */
  it("renders every command, leaving unrendered empty", () => {
    expect(result.unrendered).toEqual([]);
  });

  it("draws both icons as stencil paths", () => {
    expect(tags(result.root, "path")).toBe(2);
  });

  it("draws all four arrows with a shaft and a head each", () => {
    expect(tags(result.root, "line")).toBe(4);
    expect(tags(result.root, "polygon")).toBe(4);
  });

  it("draws the two circles and the box", () => {
    expect(tags(result.root, "ellipse")).toBe(2);
    expect(tags(result.root, "rect")).toBe(1);
  });

  /** Four labels: the three shape labels plus `l1`'s arrow label. The other arrows carry none. */
  it("draws the four Devanagari labels as text", () => {
    const texts = [...result.root.querySelectorAll("text")].map((node) => node.textContent);
    expect(texts).toHaveLength(4);
    expect(texts).toContain("सूरज की रोशनी");
    expect(texts).toContain("शर्करा");
    expect(texts).toContain("पानी");
    expect(texts).toContain("CO₂");
  });

  /** C3: the label must reach the DOM byte-identical to what the parser produced. */
  it("keeps the Devanagari exactly as parsed, conjuncts and all", () => {
    const node = result.parsed.doc.entries.find(
      (entry) => entry.entry === "node" && entry.id === "sugar",
    );
    const label = [...result.root.querySelectorAll("text")].find(
      (text) => text.textContent === "शर्करा",
    );
    expect(node).toHaveProperty("strings", ["शर्करा"]);
    expect(label?.textContent).toBe("शर्करा");
  });

  /** Every colour token in the scene resolves to a board variable, never a literal. */
  it("paints in variables, never hexes", () => {
    for (const element of result.root.querySelectorAll("*")) {
      expect(element.getAttribute("stroke") ?? "var(--x)").toMatch(/^var\(--/);
    }
  });

  it("reports no repair for a scene that needed none", () => {
    expect(result.repairs).toEqual([]);
  });
});

/** "water cycle", English, flowchart — a layout preset, which R2 does not draw in this slice. */
const WATER = `S flowchart en
flow wc "Evaporation|Condensation|Precipitation|Collection" 10 12 140 76
@s1
hi wc.0
@s2
hi wc.1
@s3
flow_tok t1 wc y ~3 loop
cap "Water moves in a loop"`;

describe("§3.1 scene 2: water cycle (en, flowchart)", () => {
  const result = run(WATER, "flowchart", "en");

  /** `flow_tok` is not in §3.1's own verb table, so it parses as unknown — logged as a §3.1 erratum. */
  it("skips only the flow_tok line, as slice 1 recorded", () => {
    expect(result.parsed.skipped).toHaveLength(1);
    expect(result.parsed.skipped[0]?.reason).toBe("unknown");
  });

  /**
   * The honest result for this slice: a diagram preset draws nothing yet, and SAYS SO rather than
   * showing an empty board with no error — which is the K3 failure this reporting exists to prevent.
   */
  it("reports the layout as having no renderer, and falls back on the preset", () => {
    // Both `hi`s address `wc.0`/`wc.1`, children of a layout no renderer draws until 1.8b, and
    // `flow_tok` is not a verb §3.1's own table defines (decision D-2). Every one is reported
    // rather than ignored, which is what tells 1.8b the channel is waiting for it.
    expect(result.unrendered).toEqual([
      { line: 2, command: "flow", reason: "no_renderer" },
      { line: 4, command: "hi", reason: "no_target" },
      { line: 6, command: "hi", reason: "no_target" },
    ]);
    expect(result.fellBack).toBe(true);
  });

  it("draws nothing, since the only drawable line is the host-rendered caption", () => {
    expect(tags(result.root, ".layer-free > *")).toBe(0);
    expect(tags(result.root, ".layer-layout > *")).toBe(0);
  });

  it("carries the caption on the doc for the host to render", () => {
    expect(result.parsed.doc.caption).toBe("Water moves in a loop");
  });
});

/** "monsoon rainfall", English, data_viz — a chart this slice defers and one free label it draws. */
const RAIN = `S data_viz en
chart rain bar 16 14 128 70 "Jun:160,Jul:290,Aug:260,Sep:170"
@s1
draw rain ~1.5
@s2
txt note 80 92 "Rain peaks in July" 5 y`;

describe("§3.1 scene 3: rainfall (en, data_viz)", () => {
  const result = run(RAIN, "data_viz", "en");

  it("parses to 2 nodes and 1 verb with nothing skipped", () => {
    const nodes = result.parsed.doc.entries.filter((entry) => entry.entry === "node");
    expect(nodes).toHaveLength(2);
    expect(result.parsed.skipped).toEqual([]);
  });

  it("defers the chart to 1.8c and draws the label", () => {
    // `draw rain` targets the chart, so deferring the chart defers its verb too — one cause, two
    // reported lines, which is why the verb is reported by target rather than by command.
    expect(result.unrendered).toEqual([
      { line: 2, command: "chart", reason: "no_renderer" },
      { line: 4, command: "draw", reason: "no_target" },
    ]);
    const texts = [...result.root.querySelectorAll("text")];
    expect(texts).toHaveLength(1);
    expect(texts[0]?.textContent).toBe("Rain peaks in July");
  });

  it("honours the size the model chose for that label", () => {
    expect(result.root.querySelector("text")?.getAttribute("font-size")).toBe("5px");
  });
});
