import type { StyleRecord } from "./types";

/** Owner's bonus group, styles 31–35: combined visual techniques. */
export const BONUS_STYLES: readonly StyleRecord[] = [
  {
    id: "animated_architecture",
    group: "bonus",
    label: { en: "Animated Architecture Diagram", hi: "सजीव तंत्र संरचना" },
    renderer: "layout",
    layout: "arch",
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["how a system works while it runs", "signals moving", "blood flow", "networks"],
    direction:
      "An architecture diagram that comes alive: components drawn first, then a pulse travelling the labelled connectors to trace one request end to end.",
  },
  {
    id: "animated_flowchart",
    group: "bonus",
    label: { en: "Animated Flowchart", hi: "सजीव प्रवाह चार्ट" },
    renderer: "layout",
    layout: "flow",
    honesty: "true",
    interaction: "stepper",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["following a path as it happens", "cycles", "decisions taken one at a time"],
    direction:
      "A flowchart whose token moves: nodes drawn first, then a highlight walking the path decision by decision, pausing wherever the narration pauses.",
  },
  {
    id: "animated_infographic",
    group: "bonus",
    label: { en: "Animated Infographic", hi: "सजीव सूचना-चित्र" },
    renderer: "svg",
    layout: "grid",
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["numbers that count up", "facts revealed in order", "a lively summary"],
    direction:
      "Infographic figures counting up from zero and bars growing to length; one statistic animates at a time, in the order the narration speaks them.",
  },
  {
    id: "exploded_3d",
    group: "bonus",
    label: { en: "3D Exploded View", hi: "त्रि-आयामी विस्फोटित दृश्य" },
    renderer: "three",
    layout: null,
    honesty: "partial",
    note: {
      en: "Parts pull apart to show what is inside, built from simple shapes.",
      hi: "भाग अलग होकर भीतर का हिस्सा दिखाते हैं; ये सरल आकृतियों से बने होते हैं।",
    },
    interaction: "3d",
    zoom: "camera",
    phase1: "html_three",
    bestFor: ["what is inside", "assemblies", "layers", "engines", "the eye", "a seed"],
    direction:
      "Primitive parts separated along one axis with thin leader lines to labels, ordered as they assemble and evenly spaced; reads as an instruction sheet.",
  },
  {
    id: "hybrid_storytelling",
    group: "bonus",
    label: { en: "Hybrid Visual Storytelling", hi: "मिश्रित दृश्य कथा" },
    renderer: "acts",
    layout: "act",
    honesty: "true",
    note: {
      en: "Several styles in one lesson, each act drawn the way that act needs.",
      hi: "एक ही पाठ में कई शैलियाँ — हर हिस्सा उसी तरह बनता है जैसी उसे ज़रूरत हो।",
    },
    interaction: "stepper",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["big topics", "a whole story", "when one style is not enough"],
    direction:
      "Distinct acts in one piece, each free to change technique, with a consistent palette and type carried across the cuts so it still reads as one story.",
  },
];
