import { setDocumentLanguage } from "../dom";
import { parseScene } from "../parser";
import { render } from "../render";
import { correctReport, type RawAuditReport } from "./report";
import { parseCommand, type RenderCommand } from "./validate";

/**
 * The engine's side of the bridge: everything that happens inside the persistent frame.
 *
 * **Nothing here runs at load time.** `connect(window)` is called by an inline script in
 * `sceneDocument.ts` after the bundle tag, because both `bundle.test.ts` and `build-board.mjs`
 * evaluate the IIFE in a VM with no `window` at all — the engine takes a `Document` as an argument,
 * so it must LOAD without one. A top-level `addEventListener` would fail the build rather than a
 * test, which is why this is a function and not a module side effect.
 *
 * It owns `ready`, `pause` and `resume` itself. The HTML path's `RUNTIME_SCRIPT` owns those there,
 * and this frame deliberately does not include it (see `sceneDocument.ts`): that script also
 * auto-runs the audit on a timer, which in a frame whose body is empty at boot means reporting a
 * blank board before any scene exists.
 */

/** The canvas is 160 × 100 units (§3.1), letterboxed to fit. */
const CANVAS_WIDTH_UNITS = 160;
const CANVAS_HEIGHT_UNITS = 100;

/** Marks the frame as paused; `BASE_STYLE` defines the rule. */
const PAUSED_CLASS = "bb-paused";

/**
 * What the engine needs from its window, declared rather than inherited.
 *
 * Narrower than `Window` on purpose. A real `window` satisfies it structurally, so
 * `connect(window)` typechecks from the inline script — and a test can hand it a stand-in with its
 * own `document`, which the shared jsdom `window` cannot be, because `connect` is once-per-document
 * by design and would leak its listener and its boot id between test cases.
 */
export interface FrameWindow {
  document: Document;
  performance: { now(): number; timeOrigin: number };
  innerWidth: number;
  innerHeight: number;
  addEventListener(
    type: "message",
    handler: (event: MessageEvent<unknown>) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  /**
   * The embedder, and the only sender whose port this frame will take.
   *
   * There is no origin to check — the parent's origin is not knowable inside a frame with an opaque
   * origin, and `allow-same-origin` is exactly what slice 3 refuses to grant — so identity is the
   * check that is available: `event.source` must be the window that embedded us. Typed `unknown`
   * because nothing here needs a `Window`, only the identity, and a test must be able to supply one.
   */
  parent: unknown;
  /**
   * Set once per DOCUMENT, so the parent can prove the frame was never reloaded.
   *
   * `performance.timeOrigin` rather than a random id: it is this document's own timeline origin, so
   * a reload necessarily changes it, and it needs no secure context — which a sandboxed frame with
   * an opaque origin is not guaranteed. A Playwright locator re-resolves after a remount and would
   * still "find the iframe", so comparing this value is what actually tests frame identity.
   */
  __bbBoot?: number;
  /** Defined by `RUNTIME_AUDIT_SCRIPT`; absent if that script failed to evaluate. */
  __bbAudit?: (
    floorPx: number,
    post: (message: { type: string; report: RawAuditReport }) => void,
  ) => void;
}

/**
 * Scene units per CSS pixel, as the frame will actually render them.
 *
 * `min` of the two axes, not `innerWidth / 160`: the board letterboxes with
 * `preserveAspectRatio` defaulting to `meet`, so a frame taller than 16:10 renders at the height's
 * scale. Taking the width alone would under-state the scale and therefore under-state the floor in
 * units — text below R4 on exactly the shape where the board has the most room.
 */
function unitsPerPixel(win: FrameWindow): number {
  const byWidth = win.innerWidth / CANVAS_WIDTH_UNITS;
  const byHeight = win.innerHeight / CANVAS_HEIGHT_UNITS;
  const scale = Math.min(byWidth, byHeight);
  return scale > 0 ? scale : 1;
}

function clearBoard(doc: Document): void {
  while (doc.body.firstChild) doc.body.removeChild(doc.body.firstChild);
}

function drawScene(win: FrameWindow, command: RenderCommand): { ms: number; unrendered: number } {
  const started = win.performance.now();
  const doc = win.document;
  const parsed = parseScene(
    { text: command.scene, preset: command.preset, lang: command.lang },
    { complete: true, presets: new Set(command.presets), langs: new Set(command.langs) },
  );

  // Per render, and from `htmlLang` rather than `lang`: the registry's tag is regional on purpose
  // (`hi-IN`), and a frame opened in one language must carry the scene's once it draws one — C3
  // fails silently otherwise, because font fallback and screen readers both read this attribute.
  setDocumentLanguage(doc, command.htmlLang, command.dir);

  const result = render(doc, parsed.doc, {
    preset: command.preset,
    fontFloorUnits: command.fontFloorPx / unitsPerPixel(win),
  });

  clearBoard(doc);
  doc.body.appendChild(result.root);
  return { ms: win.performance.now() - started, unrendered: result.unrendered.length };
}

/**
 * Runs the audit and posts the corrected report.
 *
 * `__bbAudit(0, …)` — the floor is zero ON PURPOSE. A non-zero floor makes the in-frame clamp
 * rewrite `font-size` on any label under it (`runtimeAudit.ts:97-108`), and slice 2 already draws
 * every label at the floor, so a second enforcer here would mutate attributes the render test pins.
 * `sandboxDocument.ts` documents 0 as the value that leaves the clamp inert.
 */
function reportAudit(win: FrameWindow, visualId: string, send: (message: unknown) => void): void {
  const audit = win.__bbAudit;
  if (typeof audit !== "function") return;
  audit(0, (message) => {
    send({ type: "audit", report: correctReport(message.report, win.document, visualId) });
  });
}

function handle(win: FrameWindow, data: unknown, send: (message: unknown) => void): void {
  const command = parseCommand(data);
  if (command === null) return;
  switch (command.type) {
    case "render":
      try {
        const { ms } = drawScene(win, command);
        send({ type: "rendered", visualId: command.visualId, ms });
        reportAudit(win, command.visualId, send);
      } catch (error) {
        // Per `visualId` and never fatal: one scene failing is one slot failing, and a thrown
        // handler would take the board down for every later step of the class.
        send({
          type: "render_error",
          visualId: command.visualId,
          line: 0,
          code: error instanceof Error ? error.name : "render_failed",
        });
      }
      return;
    case "reduced_motion":
      win.document.documentElement.dataset.reducedMotion = command.on ? "on" : "off";
      return;
    case "pause":
      win.document.documentElement.classList.add(PAUSED_CLASS);
      return;
    case "resume":
      win.document.documentElement.classList.remove(PAUSED_CLASS);
      return;
  }
}

/**
 * Binds the engine to a window and announces it is ready.
 *
 * The port arrives in the parent's `connect` handshake (`bridge.ts` posts `{type:"connect"}` with
 * `port2` transferred); everything after that travels on the port, never on `window.postMessage`.
 *
 * `expectedOrigin` is the embedder's absolute origin, written into the document by
 * `sceneDocument.ts` — the same value its CSP and its bundle URL are built from, so the frame is
 * told who embedded it rather than having to guess. Omitting it checks identity alone, which is
 * what a caller that does not know the origin (a VM evaluating the bundle) can offer.
 */
export function connect(win: FrameWindow, expectedOrigin?: string): void {
  if (win.__bbBoot !== undefined) return;
  win.__bbBoot = win.performance.timeOrigin;

  win.addEventListener("message", (event: MessageEvent<unknown>) => {
    const port = event.ports[0];
    const data = event.data;
    /*
     * The whole inbound trust boundary, in two comparisons.
     *
     * Identity: only the window that embedded us may hand over a port. Origin: and it must be
     * serving from where this document was built to expect. Either alone is weaker than both —
     * identity does not say the embedder is who we think, and an origin match does not say the
     * sender is the embedder rather than something it also embeds. The frame's OWN origin is
     * opaque, so `event.origin` is the sender's, which is exactly the value being checked.
     *
     * Everything after this travels on the port, so this is the only place identity is examined.
     */
    if ((event.source as unknown) !== win.parent) return;
    if (expectedOrigin !== undefined && event.origin !== expectedOrigin) return;
    if (!port || typeof data !== "object" || data === null) return;
    if ((data as { type?: unknown }).type !== "connect") return;

    const send = (message: unknown): void => port.postMessage(message);
    port.onmessage = (portEvent: MessageEvent<unknown>) => handle(win, portEvent.data, send);
    send({ type: "ready" });
  });
}
