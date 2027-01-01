import type { StyleRecord } from "./types";

/** Owner's group 5, styles 25–28: interactive. */
export const INTERACTIVE_STYLES: readonly StyleRecord[] = [
  {
    id: "interactive_simulation",
    group: "interactive",
    label: { en: "Interactive Simulation", hi: "अन्तःक्रियात्मक सिमुलेशन" },
    renderer: "chart",
    layout: null,
    honesty: "partial",
    note: {
      en: "Only the models Aria knows: pendulum, projectile, spring, orbit, wave and gas.",
      hi: "केवल वे मॉडल जो Aria के पास हैं: लोलक, प्रक्षेप्य, स्प्रिंग, कक्षा, तरंग और गैस।",
    },
    interaction: "sim",
    zoom: "host",
    phase1: "scene",
    bestFor: ["physics you can try", "changing a value and watching", "experiments"],
    direction:
      "A plain stage holding the moving body, a visible ruler or axis for scale, and labelled sliders beneath; the controls are part of the picture, not chrome.",
  },
  {
    id: "step_interactive",
    group: "interactive",
    label: { en: "Step-by-step Interactive", hi: "चरण-दर-चरण अन्तःक्रिया" },
    renderer: "svg",
    layout: null,
    honesty: "true",
    interaction: "stepper",
    zoom: "viewbox",
    phase1: "scene",
    bestFor: ["solving a problem", "working through a method", "learning at your own pace"],
    direction:
      "One stage revealed in numbered steps with earlier steps dimmed but still visible; the active step carries the only accent colour; a clear step indicator.",
  },
  {
    id: "interactive_3d_model",
    group: "interactive",
    label: { en: "Interactive 3D Model", hi: "अन्तःक्रियात्मक त्रि-आयामी मॉडल" },
    renderer: "three",
    layout: null,
    honesty: "partial",
    note: {
      en: "Models assembled from simple shapes; no scanned or imported 3D objects.",
      hi: "सरल आकृतियों से जोड़े गए मॉडल; बाहर से लाई गई त्रि-आयामी वस्तुएँ नहीं।",
    },
    interaction: "3d",
    zoom: "camera",
    phase1: "html_three",
    bestFor: ["turn it and look", "shapes", "crystals", "organs", "the solar system"],
    direction:
      "An assembly of primitive solids in neutral studio light on a simple ground plane, with leader labels to named parts; matte, untextured, nothing imported.",
  },
  {
    id: "ar_vr",
    group: "interactive",
    label: { en: "AR / VR View", hi: "एआर / वीआर दृश्य" },
    renderer: "three",
    layout: null,
    honesty: "approximated",
    note: {
      en: "A 3D viewer you look around in. There is no camera passthrough, so it is not real AR.",
      hi: "एक त्रि-आयामी दृश्य जिसमें आप चारों ओर देख सकते हैं। कैमरे का दृश्य नहीं आता, इसलिए यह असली एआर नहीं है।",
    },
    interaction: "3d",
    zoom: "camera",
    phase1: "html_three",
    bestFor: ["being inside a place", "scale", "standing in the scene"],
    direction:
      "A wide viewpoint from inside the scene rather than looking at it: horizon visible, objects at human scale; a VR viewer look, with no camera passthrough.",
  },
];
