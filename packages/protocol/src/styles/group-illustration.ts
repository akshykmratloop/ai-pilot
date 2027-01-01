import type { StyleRecord } from "./types";

/** Owner's group 1, styles 1–5: illustration and sketch. */
export const ILLUSTRATION_STYLES: readonly StyleRecord[] = [
  {
    id: "hand_drawn_sketch",
    group: "illustration",
    label: { en: "Hand-drawn Sketch", hi: "हाथ से बना रेखाचित्र" },
    renderer: "sketch",
    layout: null,
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["biology parts", "anatomy", "field notes", "how something is built", "first drafts"],
    direction:
      "Pencil-weight strokes with visible overdraw and open corners; no fills, hatching for shade; handwritten labels on leader lines; one ink colour plus an accent.",
  },
  {
    id: "doodle",
    group: "illustration",
    label: { en: "Doodle", hi: "डूडल" },
    renderer: "sketch",
    layout: null,
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["playful topics", "young children", "simple ideas", "memory aids"],
    direction:
      "Loose single-weight outlines with a deliberate wobble; no fills; rounded friendly shapes; hand-lettered labels; two or three bright colours on bare board.",
  },
  {
    id: "flat_vector",
    group: "illustration",
    label: { en: "Flat Vector", hi: "सपाट वेक्टर" },
    renderer: "svg",
    layout: null,
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["clear diagrams", "processes", "objects", "most science topics"],
    direction:
      "Clean geometric shapes, flat fills, no gradients or outlines; generous whitespace; four or five palette colours; labels set beside the shapes, never on them.",
  },
  {
    id: "comic_strip",
    group: "illustration",
    label: { en: "Comic Strip", hi: "कॉमिक पट्टी" },
    renderer: "svg",
    layout: "panel",
    honesty: "true",
    note: {
      en: "Panels and captions, not drawn characters.",
      hi: "पट्टियाँ और कैप्शन, बनाए हुए पात्र नहीं।",
    },
    interaction: "stepper",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["stories", "history", "cause and effect", "a sequence of events"],
    direction:
      "A ruled panel grid with thick gutters; flat fills inside bold panel borders; a caption box at each panel's top-left; action shown by arrows, never by faces.",
  },
  {
    id: "isometric",
    group: "illustration",
    label: { en: "Isometric", hi: "आइसोमेट्रिक" },
    renderer: "iso",
    layout: null,
    honesty: "true",
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["buildings", "machines", "layered systems", "rooms and spaces"],
    direction:
      "True thirty-degree axonometric with no perspective convergence; one light and one shadow tone per face; labels floating above the object on thin leaders.",
  },
];
