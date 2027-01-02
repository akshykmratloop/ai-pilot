// @vitest-environment node
import { LANG_CODES, STYLE_IDS } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { parseScene, type ParseOptions } from "./parser";
import { CAPS, type SceneEntry } from "./sceneGraph";

/**
 * The valid sets arrive as OPTIONS, never as a runtime import: `@aipilot/protocol` pulls in Zod and
 * everything in this directory is compiled into the sandbox bundle (§3.11). The tests may import it
 * because they run in node, not in the frame — `importHygiene.test.ts` is what holds the line.
 */
const OPTS: ParseOptions = {
  complete: true,
  presets: new Set(STYLE_IDS),
  langs: new Set(LANG_CODES),
};

function parse(text: string, over: Partial<ParseOptions> = {}, preset = "flat_vector") {
  return parseScene({ text, preset, lang: "en" }, { ...OPTS, ...over });
}

function counts(entries: readonly SceneEntry[]) {
  return {
    nodes: entries.filter((entry) => entry.entry === "node").length,
    verbs: entries.filter((entry) => entry.entry === "verb").length,
  };
}

/**
 * §3.1's three worked example scenes, verbatim. These are the grammar's own statement of what it
 * accepts, so if the parser disagrees with them one of the two is wrong — and the counts below were
 * checked line by line against the plan before being written here.
 */
describe("the three example scenes of §3.1", () => {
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
pulse leaf ~2 loop
`;

  const WATER = `S flowchart en
flow wc "Evaporation|Condensation|Precipitation|Collection" 10 12 140 76
@s1
hi wc.0
@s2
hi wc.1
@s3
flow_tok t1 wc y ~3 loop
cap "Water moves in a loop"
`;

  const RAIN = `S data_viz en
chart rain bar 16 14 128 70 "Jun:160,Jul:290,Aug:260,Sep:170"
@s1
draw rain ~1.5
@s2
txt note 80 92 "Rain peaks in July" 5 y
`;

  it("reads the plants scene as 9 objects, 1 verb and no skips", () => {
    const result = parse(PLANTS, {}, "flat_vector");
    expect(counts(result.doc.entries)).toEqual({ nodes: 9, verbs: 1 });
    expect(result.skipped).toEqual([]);
  });

  it("carries the Hindi labels through untouched", () => {
    const result = parse(PLANTS, {}, "flat_vector");
    const strings = result.doc.entries.flatMap((e) => (e.entry === "node" ? e.strings : []));
    expect(strings).toContain("सूरज की रोशनी");
    expect(strings).toContain("शर्करा");
    expect(result.repairs).toEqual([]);
  });

  /**
   * The water scene is the one that exercises G1 and the `flow_tok` erratum together: the quoted
   * list makes line 2 the LAYOUT, and `flow_tok` on line 8 is not in §3.1's own verb table, so it
   * is one honest skip rather than a verb invented to make the example pass.
   */
  it("reads the water scene as 2 objects, 2 verbs and exactly one skip", () => {
    const result = parse(WATER, {}, "flowchart");
    expect(counts(result.doc.entries)).toEqual({ nodes: 2, verbs: 2 });
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]).toMatchObject({ reason: "unknown", code: "unknown_command" });
    expect(result.skipped[0]?.detail).toBe("flow_tok");
  });

  it("keeps the water scene's caption", () => {
    expect(parse(WATER, {}, "flowchart").doc.caption).toBe("Water moves in a loop");
  });

  it("reads the rain scene as 2 objects, 1 verb and no skips", () => {
    const result = parse(RAIN, {}, "data_viz");
    expect(counts(result.doc.entries)).toEqual({ nodes: 2, verbs: 1 });
    expect(result.skipped).toEqual([]);
  });

  /**
   * The chart's data string is 31 graphemes here, but the cap that applies to it is the chart's 400
   * and not a label's 60. A draft that capped every string at 60 cut the tail off longer series and
   * reported it as a truncation of a label.
   */
  it("measures a chart's data against the chart cap, not the label cap", () => {
    const series = Array.from({ length: 20 }, (_, i) => `M${i}:${i * 7}`).join(",");
    expect([...series].length).toBeGreaterThan(CAPS.label);
    const result = parse(`S data_viz en\nchart r bar 1 2 3 4 "${series}"\n`, {}, "data_viz");
    expect(result.repairs).toEqual([]);
    const node = result.doc.entries.find((e) => e.entry === "node");
    expect(node?.entry === "node" && node.strings[0]).toBe(series);
  });
});

describe("the four tolerance properties (§3.1)", () => {
  it("skips an unknown command and keeps parsing the rest", () => {
    const result = parse("S flat_vector en\nwobble a 1 2\ncirc c 10 10 5\n");
    expect(counts(result.doc.entries).nodes).toBe(1);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]?.reason).toBe("unknown");
  });

  it("ignores blank lines and comments without counting them", () => {
    const result = parse("S flat_vector en\n\n// a note\n\ncirc c 10 10 5\n");
    expect(counts(result.doc.entries).nodes).toBe(1);
    expect(result.skipped).toEqual([]);
  });

  it("separates a malformed line from an unknown one", () => {
    const result = parse("S flat_vector en\ncirc c 10\n");
    expect(result.skipped[0]?.reason).toBe("malformed");
    expect(result.skipped[0]?.code).toBe("bad_arguments");
  });

  describe("executing only completed lines", () => {
    it("withholds a trailing partial line on a streaming prefix", () => {
      const result = parse("S flat_vector en\ncirc c 10 10 5\nbox b 1 2", { complete: false });
      expect(counts(result.doc.entries).nodes).toBe(1);
      expect(result.pending).toBe("box b 1 2");
      expect(result.skipped).toEqual([]);
    });

    it("executes the last line once its newline arrives", () => {
      const result = parse("S flat_vector en\ncirc c 10 10 5\nbox b 1 2 3 4\n", {
        complete: false,
      });
      expect(counts(result.doc.entries).nodes).toBe(2);
      expect(result.pending).toBeNull();
    });

    /** A chunk ending in `\r` is mid-CRLF: the `\n` has not arrived, so the line is not finished. */
    it("treats a line ending in a bare carriage return as incomplete", () => {
      const result = parse("S flat_vector en\nbox b 1 2 3 4\r", { complete: false });
      expect(counts(result.doc.entries).nodes).toBe(0);
      expect(result.pending).toBe("box b 1 2 3 4\r");
    });

    it("executes everything when the document is complete, newline or not", () => {
      const result = parse("S flat_vector en\nbox b 1 2 3 4");
      expect(counts(result.doc.entries).nodes).toBe(1);
      expect(result.pending).toBeNull();
    });

    it("reports consumed lines so an incremental executor can resume", () => {
      const result = parse("S flat_vector en\ncirc c 10 10 5\nbox b 1 2", { complete: false });
      expect(result.consumedLines).toBe(2);
    });
  });

  describe("caps", () => {
    it("skips objects past the 2D cap rather than dropping the picture", () => {
      const lines = Array.from({ length: CAPS.objects2d + 3 }, (_, i) => `circ c${i} 10 10 5`);
      const result = parse(`S flat_vector en\n${lines.join("\n")}\n`);
      expect(counts(result.doc.entries).nodes).toBe(CAPS.objects2d);
      expect(result.skipped).toHaveLength(3);
      expect(result.skipped[0]?.code).toBe("cap_objects");
    });

    it("skips verbs past the verb cap", () => {
      const lines = Array.from({ length: CAPS.verbs + 2 }, () => "pulse c0");
      const result = parse(`S flat_vector en\ncirc c0 10 10 5\n${lines.join("\n")}\n`);
      expect(counts(result.doc.entries).verbs).toBe(CAPS.verbs);
      expect(result.skipped.filter((s) => s.code === "cap_verbs")).toHaveLength(2);
    });
  });
});

describe("skips and repairs are separate channels", () => {
  /** The property the 1.8a gate depends on: a repaired line is not a skipped line. */
  it("reports an over-long label as one repair and no skip", () => {
    const long = "क".repeat(CAPS.label + 1);
    const result = parse(`S flat_vector en\ncirc c 10 10 5 "${long}" y\n`);
    expect(result.skipped).toEqual([]);
    expect(result.repairs).toHaveLength(1);
    expect(result.repairs[0]?.kind).toBe("truncated");
    expect(counts(result.doc.entries).nodes).toBe(1);
  });

  it("reports a stripped invisible as a repair, so a silently altered label is still visible", () => {
    // Built from the code point rather than written inline: a literal zero-width space in source is
    // invisible to a reviewer, and the formatter turns the escape into one.
    const label = `सूरज${String.fromCodePoint(0x200b)}की`;
    const result = parse(`S flat_vector en\ncirc c 10 10 5 "${label}" y\n`);
    expect(result.repairs[0]?.kind).toBe("invisible_stripped");
    expect(result.skipped).toEqual([]);
  });

  // A `path` whose `d` is not path data is the other way a line is repaired or skipped; that whole
  // channel lives in `parser.path.test.ts`, which is also where the truncation interaction is.

  it("reports a header that disagrees with the item's preset, rather than preferring it", () => {
    const result = parse("S doodle en\ncirc c 10 10 5\n", {}, "flat_vector");
    expect(result.repairs.some((r) => r.kind === "header_mismatch")).toBe(true);
    // The header still takes effect as the EFFECTIVE preset; the producer reconciles the two.
    expect(result.doc.preset).toBe("doodle");
  });

  it("keeps the preset in force when a restyle names an unknown one", () => {
    const result = parse("S flat_vector en\ncirc c 10 10 5\ns interpretive_dance\n");
    expect(result.doc.preset).toBe("flat_vector");
    expect(result.repairs.some((r) => r.detail.includes("unknown preset"))).toBe(true);
  });
});
