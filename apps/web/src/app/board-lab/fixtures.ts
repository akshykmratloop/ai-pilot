import type { LangCode, StyleId } from "@aipilot/protocol";

/**
 * §3.1's own three worked scenes, as fixtures for the lab route.
 *
 * The grammar's examples rather than scenes written for this page, for the reason
 * `render.scenes.test.ts` records: a fixture I write encodes what I believe the parser produces, and
 * testing against the plan's own text is what found four defects in slice 1 — two of them in §3.1.
 * The same text is pinned by `fixtures.test.ts` against that suite's copies, so the lab and the unit
 * tests can never drift into showing different pictures.
 *
 * Two of the three cannot be drawn yet, and that is shown rather than hidden: layouts are 1.8b and
 * charts are 1.8c, so `flow` and `chart` parse cleanly and render nothing. A lab route that only
 * carried the drawable scene would make the engine look finished.
 */

export interface LabFixture {
  id: string;
  title: string;
  /** The preset §3.1 writes the scene in. The preset control overrides it. */
  preset: StyleId;
  /** The language §3.1 writes the labels in. The language control overrides it. */
  lang: LangCode;
  text: string;
  /** Names the task that will draw this scene, or null when this slice already does. */
  pending: string | null;
}

/** Scene 1: every 2D shape kind, four arrows and Devanagari labels. Fully drawn by this slice. */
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

/** Scene 2: one `flow` layout and nothing else, so today it draws an empty board — R11's case. */
const WATER_CYCLE = `S flowchart en
flow wc "Evaporation|Condensation|Precipitation|Collection" 10 12 140 76
@s1
hi wc.0
@s2
hi wc.1
@s3
flow_tok t1 wc y ~3 loop
cap "Water moves in a loop"`;

/** Scene 3: a `chart` that cannot be drawn yet beside a `txt` that can, so it draws in part. */
const RAINFALL = `S data_viz en
chart rain bar 16 14 128 70 "Jun:160,Jul:290,Aug:260,Sep:170"
@s1
draw rain ~1.5
@s2
txt note 80 92 "Rain peaks in July" 5 y`;

export const LAB_FIXTURES: readonly LabFixture[] = [
  {
    id: "plants",
    title: "How plants make food",
    preset: "flat_vector",
    lang: "hi",
    text: PLANTS,
    pending: null,
  },
  {
    id: "water-cycle",
    title: "The water cycle",
    preset: "flowchart",
    lang: "en",
    text: WATER_CYCLE,
    pending: "layouts land in 1.8b, so this board is empty and R11 should say so",
  },
  {
    id: "rainfall",
    title: "Monsoon rainfall",
    preset: "data_viz",
    lang: "en",
    text: RAINFALL,
    pending: "charts land in 1.8c, so only the caption text draws",
  },
];
