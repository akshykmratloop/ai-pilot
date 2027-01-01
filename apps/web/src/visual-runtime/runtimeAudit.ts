/**
 * The DOM-reading half of the picture audit, concatenated into the sandbox IIFE.
 *
 * It only MEASURES: `getCTM()` for the user-unit-to-pixel scale, the authored font size, and
 * `measureText` twice per label for the tofu comparison. Every threshold, and every decision
 * about what counts as a violation, lives in `audit.ts` on the parent side — this script has no
 * copy of them, because a second copy inside a string is untestable and drifts.
 *
 * Runs 800 ms after first paint (§3.7), by which time CSS and SMIL have settled but a 12-second
 * loop has not finished. The loop-end pass waits for 1.11: `READY_TIMEOUT_MS` is 8 s and a 12 s
 * loop outlives it, so measuring at loop end needs that task's timer rework first.
 *
 * It also applies the in-frame font clamp, which is the only thing it changes. The clamp is
 * deliberately crude and 1.11 replaces it: raising a font size AFTER layout is itself how labels
 * end up overlapping, which is the other half of K4 — so it is a stopgap that makes text
 * readable, not a fix.
 */
export const AUDIT_DELAY_MS = 800;
export const MAX_AUDITED_TEXTS = 16;
export const MAX_AUDIT_TEXT_CHARS = 80;

export const RUNTIME_AUDIT_SCRIPT = String.raw`(function () {
  "use strict";
  var win = window, doc = document;
  var MAX_TEXTS = ${MAX_AUDITED_TEXTS}, MAX_CHARS = ${MAX_AUDIT_TEXT_CHARS};

  /* User units to CSS px, from the rendered matrix rather than from the viewBox, so it stays
     right when the author writes a viewBox we did not ask for. */
  function scaleOf(svg) {
    try {
      var ctm = svg.getScreenCTM();
      if (!ctm) return 0;
      /* The x scale of the matrix. With preserveAspectRatio="meet" both axes share it. */
      return Math.sqrt(ctm.a * ctm.a + ctm.b * ctm.b);
    } catch (ignored) { return 0; }
  }

  function authoredFontUnits(node) {
    var attr = node.getAttribute && node.getAttribute("font-size");
    var parsed = attr ? parseFloat(attr) : NaN;
    if (!isNaN(parsed)) return parsed;
    try {
      /* Computed style is in px of the FRAME, so divide back out by the scale at the call site. */
      return parseFloat(win.getComputedStyle(node).fontSize) || 0;
    } catch (ignored) { return 0; }
  }

  /* Two widths for the same string: the picture's font, and a font we know has no Devanagari.
     Equal widths mean every glyph came back as the same .notdef box (R13). */
  var probe = null;
  function measureWidths(text, family) {
    if (!probe) {
      var canvas = doc.createElement("canvas");
      probe = canvas.getContext ? canvas.getContext("2d") : null;
    }
    if (!probe) return null;
    try {
      probe.font = "16px " + family;
      var actual = probe.measureText(text).width;
      probe.font = "16px 'NoSuchFontAnywhere'";
      var fallback = probe.measureText(text).width;
      return { actual: actual, fallback: fallback };
    } catch (ignored) { return null; }
  }

  function collect() {
    var svg = doc.querySelector("svg");
    var scale = svg ? scaleOf(svg) : 0;
    var nodes = doc.body ? doc.body.querySelectorAll("*").length : 0;
    var texts = [];
    var labels = doc.querySelectorAll("svg text, svg tspan, [data-label]");
    for (var i = 0; i < labels.length && texts.length < MAX_TEXTS; i += 1) {
      var node = labels[i];
      var content = (node.textContent || "").trim();
      if (!content) continue;
      var family = "";
      try { family = win.getComputedStyle(node).fontFamily || ""; } catch (ignored) { family = ""; }
      var widths = measureWidths(content, family);
      texts.push({
        text: content.slice(0, MAX_CHARS),
        fontSizeUnits: authoredFontUnits(node),
        widthPx: widths ? widths.actual : 0,
        tofuWidthPx: widths ? widths.fallback : null
      });
    }
    return {
      scale: scale,
      renderedNodes: nodes,
      langAttribute: doc.documentElement.getAttribute("lang"),
      texts: texts
    };
  }

  /* The stopgap clamp. Applied only where the rendered size is under the floor the parent
     injected, and only to the font size — never to position, because moving a label after
     layout is what produces overlapping labels. */
  function clamp(report, floorPx) {
    if (!floorPx || report.scale <= 0) return;
    var minUnits = floorPx / report.scale;
    var labels = doc.querySelectorAll("svg text, svg tspan");
    for (var i = 0; i < labels.length; i += 1) {
      var node = labels[i];
      var units = authoredFontUnits(node);
      if (units > 0 && units < minUnits) {
        try { node.setAttribute("font-size", String(Math.ceil(minUnits))); } catch (ignored) { /* read-only node */ }
      }
    }
  }

  win.__bbAudit = function (floorPx, post) {
    try {
      var report = collect();
      clamp(report, floorPx);
      post({ type: "audit", report: report });
    } catch (ignored) { /* a picture that cannot be measured is still a picture */ }
  };
})();`;
