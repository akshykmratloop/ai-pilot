import type { StyleRecord } from "./types";

/** Owner's group 4, styles 20–24: graphics and data. */
export const DATA_STYLES: readonly StyleRecord[] = [
  {
    id: "infographic",
    group: "graphics_data",
    label: { en: "Infographic", hi: "सूचना-चित्र" },
    renderer: "svg",
    layout: "grid",
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["facts worth remembering", "summaries", "counts", "a whole topic on one board"],
    direction:
      "Numbers as the heroes: large figures with small captions, icon-and-statistic pairs, strong section rules; dense but ordered, reading clearly downward.",
  },
  {
    id: "data_viz",
    group: "graphics_data",
    label: { en: "Data Visualisation", hi: "आँकड़ा दृश्य" },
    renderer: "chart",
    layout: null,
    honesty: "true",
    interaction: "2d",
    zoom: "axis",
    phase1: "scene",
    bestFor: ["measurements", "comparisons", "trends", "rainfall", "population", "results"],
    direction:
      "An honest chart: labelled axes, a zero baseline, direct data labels rather than a legend; one accent colour reserved for the series that matters.",
  },
  {
    id: "timeline",
    group: "graphics_data",
    label: { en: "Timeline", hi: "समयरेखा" },
    renderer: "svg",
    layout: "timeline",
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["history", "dates", "eras", "the order things happened", "evolution"],
    direction:
      "A single spine with evenly scaled date ticks and events alternating above and below it; short labels; the spine is the only strong line in the picture.",
  },
  {
    id: "dashboard",
    group: "graphics_data",
    label: { en: "Dashboard", hi: "डैशबोर्ड" },
    renderer: "chart",
    layout: "grid",
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["several numbers at once", "monitoring", "a status overview"],
    direction:
      "A grid of bordered tiles, each holding one number and one small chart, with consistent padding; the most important tile largest and at the top left.",
  },
  {
    id: "before_after",
    group: "graphics_data",
    label: { en: "Before and After", hi: "पहले और बाद" },
    renderer: "svg",
    layout: "row",
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["change", "effects", "erosion", "reactions", "two states side by side"],
    direction:
      "Two panes of identical size and framing split by one strong divider, both labelled, same scale and viewpoint; only the subject itself differs.",
  },
];
