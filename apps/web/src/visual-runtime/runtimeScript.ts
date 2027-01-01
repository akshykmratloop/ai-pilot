/**
 * Inline script injected into the sandbox document *before* the untrusted fragment.
 * Plain ES2020, no network, no DOM access beyond its own document. It:
 *  - adopts the first MessagePort handed over by the parent and talks only over it;
 *  - reports uncaught errors / rejections as `{type:"error"}` (300-char cap);
 *  - posts `{type:"ready"}` after the first animation frame following `load`;
 *  - pauses/resumes CSS animations, SMIL and requestAnimationFrame on request, keeping
 *    frame timestamps and `performance.now()` continuous so clocks never jump.
 *  - runs the picture audit once the drawing has settled, reporting `{type:"audit"}`.
 * Natives are captured up front so the fragment redefining globals cannot break it.
 */
import { AUDIT_DELAY_MS } from "./runtimeAudit";

export const RUNTIME_SCRIPT = String.raw`(function () {
  "use strict";
  var AUDIT_DELAY_MS = ${AUDIT_DELAY_MS};
  var win = window, doc = document, perf = win.performance;
  var nativeRaf = win.requestAnimationFrame.bind(win);
  var nativeCaf = win.cancelAnimationFrame.bind(win);
  var nativeNow = perf.now.bind(perf);
  var nativeTimeout = win.setTimeout.bind(win);
  var port = null, queue = [], errorsSent = 0, readySent = false;
  var paused = false, pausedAt = 0, pausedTotal = 0;
  var frames = {}, nextFrameId = 0;

  function virtualNow() {
    return (paused ? pausedAt : nativeNow()) - pausedTotal;
  }
  function post(message) {
    if (port) {
      try { port.postMessage(message); } catch (ignored) { /* port closed by parent */ }
    } else if (queue.length < 20) {
      queue.push(message);
    }
  }
  function reportError(value) {
    if (errorsSent >= 5) return;
    errorsSent += 1;
    var text = value && value.message ? value.message : value;
    try { text = String(text); } catch (ignored) { text = "Unknown error"; }
    post({ type: "error", message: text.slice(0, 300) });
  }
  win.addEventListener("error", function (event) {
    reportError(event.error || event.message || "Script error");
  });
  win.addEventListener("unhandledrejection", function (event) {
    reportError(event.reason || "Unhandled promise rejection");
  });

  function schedule(id) {
    var entry = frames[id];
    entry.nativeId = nativeRaf(function (timestamp) {
      delete frames[id];
      entry.callback(timestamp - pausedTotal);
    });
  }
  win.requestAnimationFrame = function (callback) {
    nextFrameId += 1;
    frames[nextFrameId] = { callback: callback, nativeId: null };
    if (!paused) schedule(nextFrameId);
    return nextFrameId;
  };
  win.cancelAnimationFrame = function (id) {
    var entry = frames[id];
    if (!entry) return;
    if (entry.nativeId !== null) nativeCaf(entry.nativeId);
    delete frames[id];
  };
  try { perf.now = virtualNow; } catch (ignored) { /* read-only in exotic engines */ }

  function setPaused(next) {
    if (next === paused) return;
    var t = nativeNow();
    if (next) pausedAt = t; else pausedTotal += t - pausedAt;
    paused = next;
    doc.documentElement.classList.toggle("bb-paused", next);
    var svgs = doc.getElementsByTagName("svg");
    for (var i = 0; i < svgs.length; i += 1) {
      try { if (next) svgs[i].pauseAnimations(); else svgs[i].unpauseAnimations(); } catch (ignored) { /* not an SVG root */ }
    }
    for (var id in frames) {
      var entry = frames[id];
      if (next && entry.nativeId !== null) { nativeCaf(entry.nativeId); entry.nativeId = null; }
      else if (!next && entry.nativeId === null) schedule(id);
    }
  }

  function onPortMessage(event) {
    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "pause") setPaused(true);
    else if (data.type === "resume") setPaused(false);
  }
  function onWindowMessage(event) {
    if (port || event.source !== win.parent || !event.ports || !event.ports[0]) return;
    event.stopImmediatePropagation();
    win.removeEventListener("message", onWindowMessage);
    port = event.ports[0];
    port.onmessage = onPortMessage;
    var pending = queue;
    queue = [];
    for (var i = 0; i < pending.length; i += 1) post(pending[i]);
  }
  win.addEventListener("message", onWindowMessage);

  function announceReady() {
    if (readySent) return;
    readySent = true;
    post({ type: "ready" });
  }
  /* The audit runs once the picture has settled, and never blocks ready: a measured fault is a
     picture worth improving, not a picture worth withholding. The floor is injected by the
     parent (window.__bbFloorPx) because it depends on the level and language, which the frame
     does not know. */
  function runAudit() {
    if (typeof win.__bbAudit === "function") win.__bbAudit(win.__bbFloorPx || 0, post);
  }
  function onLoad() {
    nativeRaf(announceReady);
    nativeTimeout(announceReady, 1000);
    nativeTimeout(runAudit, AUDIT_DELAY_MS);
  }
  if (doc.readyState === "complete") onLoad(); else win.addEventListener("load", onLoad);
})();`;
