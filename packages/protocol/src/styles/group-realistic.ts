import type { StyleRecord } from "./types";

/**
 * Owner's group 6, styles 29–30: realistic and cinematic. Both are honestly approximations —
 * a browser drawing shapes on a blackboard cannot photograph anything.
 */
export const REALISTIC_STYLES: readonly StyleRecord[] = [
  {
    id: "photorealistic_cinematic",
    group: "realistic",
    label: { en: "Photorealistic / Cinematic", hi: "यथार्थवादी / सिनेमाई" },
    renderer: "cinematic3d",
    layout: null,
    honesty: "approximated",
    note: {
      en: "A cinematic look with lighting and depth. Nothing here is a photograph.",
      hi: "रोशनी और गहराई के साथ सिनेमा जैसी दिखावट। यहाँ कुछ भी असली तस्वीर नहीं है।",
    },
    interaction: "3d",
    zoom: "camera",
    phase1: "html_three",
    bestFor: ["awe", "space", "scale", "a dramatic opening to a topic"],
    direction:
      "Cinematic framing with dramatic single-source lighting, soft falloff and depth haze; rich but restrained colour; a filmic look, not a photograph.",
  },
  {
    id: "mixed_media",
    group: "realistic",
    label: { en: "Mixed Media", hi: "मिश्रित माध्यम" },
    renderer: "svg",
    layout: null,
    honesty: "approximated",
    note: {
      en: "A collage look made from textures and shapes, not real cut paper or photos.",
      hi: "बनावट और आकृतियों से बनी कोलाज जैसी दिखावट — असली कागज़ या तस्वीरें नहीं।",
    },
    interaction: "2d",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["art topics", "culture", "texture", "a hand-made feel"],
    direction:
      "Layered textures reading as cut paper, tape and newsprint over a flat base, with torn edges and slight rotation; a collage look, assembled not drawn.",
  },
];
