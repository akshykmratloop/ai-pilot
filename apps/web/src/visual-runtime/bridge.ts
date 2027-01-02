import {
  isWithinSizeCap,
  parseChildMessage,
  type AuditReport,
  type ParentMessage,
} from "./messages";

export const READY_TIMEOUT_MS = 8_000;
export const READY_TIMEOUT_MESSAGE = "The picture took too long to draw";
export const FRAME_UNAVAILABLE_MESSAGE = "The blackboard frame could not start";

/**
 * How long one scene may take before its slot is marked failed.
 *
 * Separate from `READY_TIMEOUT_MS`, which guards the frame's BOOT and has nothing to say about a
 * scene that never came back. `TASKS.md` records "a stream ending without done leaves the UI
 * shimmering forever" as defect K7, and a persistent frame brings that failure mode back on a new
 * path: the frame is alive, so nothing times out, and the slot shimmers for the rest of the class.
 */
export const RENDER_TIMEOUT_MS = 10_000;
export const RENDER_TIMEOUT_CODE = "render_timeout";

export interface BridgeOptions {
  onReady?: () => void;
  /** Called at most once per bridge. The text is untrusted: render it as plain text only. */
  onError?: (message: string) => void;
  /**
   * What the frame measured about the picture. May fire more than once (first paint, loop end).
   *
   * Measurements, not verdicts: the caller evaluates them with `auditVisual`, which needs the
   * level, language and planned labels that only the parent knows. The strings inside are
   * model-written and already capped and cleaned by the schema, but they are still untrusted
   * text: log them, never render them as markup.
   */
  onAudit?: (report: AuditReport) => void;
  /** One scene drawn. Fires once per `visualId`, as often as there are pictures. */
  onRendered?: (visualId: string, ms: number) => void;
  /**
   * One scene failed — that slot, not the board.
   *
   * Deliberately NOT routed through `onError`: `fail()` latches, which is right for "the frame
   * never booted" and wrong for "step 3's picture did not draw", because a latched bridge means
   * every later step of the class shows a fallback card too. Non-latching, and the frame-level
   * `error` stays the one exception that recreates the frame.
   */
  onRenderError?: (visualId: string, line: number, code: string) => void;
  readyTimeoutMs?: number;
  renderTimeoutMs?: number;
}

export interface Bridge {
  send(message: ParentMessage): void;
  /**
   * How many times the iframe element has fired `load`.
   *
   * The honest test of frame identity from the parent's side. "Exactly one `ready` per class"
   * cannot fail — `connect()` latches on `connected`, so a reloaded document is never handed a
   * port, and `ready` latches besides — so the parent would count one either way, on a healthy
   * frame and on the remount the assertion exists to catch. This number does change.
   */
  loads(): number;
  /** Closes the port and clears timers; safe to call repeatedly. */
  dispose(): void;
}

/**
 * Parent half of the sandbox protocol. A private MessageChannel is handed to the iframe
 * after it loads (targetOrigin "*" is unavoidable for an opaque srcdoc origin); from then on
 * the parent listens ONLY on its own port, so window "message" traffic can never be mistaken
 * for the sandbox. Every inbound payload is Zod-validated and silently dropped if invalid.
 */
export function createBridge(iframe: HTMLIFrameElement, options: BridgeOptions): Bridge {
  const { port1, port2 } = new MessageChannel();
  let disposed = false;
  let connected = false;
  let ready = false;
  let failed = false;
  let loads = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** One timer per in-flight scene, so a slow step 3 cannot cancel step 4's deadline. */
  const renderTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const settleRender = (visualId: string): void => {
    const pending = renderTimers.get(visualId);
    if (pending === undefined) return;
    clearTimeout(pending);
    renderTimers.delete(visualId);
  };

  const fail = (message: string): void => {
    if (disposed || failed) return;
    failed = true;
    clearTimer();
    options.onError?.(message);
  };

  /**
   * Every message type is named here, and that is deliberate.
   *
   * This used to be "error, or else ready": anything that was not an error fell through to the
   * ready branch. Adding `audit` to the protocol without adding it here would therefore have
   * marked the picture ready on its first audit report AND swallowed the report — a channel that
   * silently corrupts the state it was added beside. A `switch` over the union means the next
   * message type cannot be added without the compiler asking what to do with it.
   */
  const handleMessage = (data: unknown): void => {
    if (disposed) return;
    const message = parseChildMessage(data);
    if (message === null) return;
    switch (message.type) {
      case "error":
        fail(message.message);
        return;
      case "audit":
        // Reported, never fatal: a small label is a bad picture, not a broken one, and the
        // student is better served by a flawed picture than by a fallback card. 1.11 acts on it.
        options.onAudit?.(message.report);
        return;
      case "ready":
        if (ready) return;
        ready = true;
        clearTimer();
        options.onReady?.();
        return;
      case "rendered":
        settleRender(message.visualId);
        options.onRendered?.(message.visualId, message.ms);
        return;
      case "render_error":
        settleRender(message.visualId);
        options.onRenderError?.(message.visualId, message.line, message.code);
        return;
    }
  };

  const connect = (): void => {
    if (disposed || connected) return;
    connected = true;
    const target = iframe.contentWindow;
    if (!target) {
      fail(FRAME_UNAVAILABLE_MESSAGE);
      return;
    }
    target.postMessage({ type: "connect" }, "*", [port2]);
  };

  /**
   * Counts loads and then hands over the port.
   *
   * The count is also written to the element, so a Playwright spec can read frame identity without
   * any application plumbing — a locator re-resolves after a remount and would still find an
   * iframe, so the number is the assertion.
   */
  const onLoad = (): void => {
    loads += 1;
    iframe.dataset.boardLoads = String(loads);
    connect();
  };

  const armRenderTimeout = (visualId: string): void => {
    settleRender(visualId);
    const wait = options.renderTimeoutMs ?? RENDER_TIMEOUT_MS;
    renderTimers.set(
      visualId,
      setTimeout(() => {
        renderTimers.delete(visualId);
        options.onRenderError?.(visualId, 0, RENDER_TIMEOUT_CODE);
      }, wait),
    );
  };

  port1.onmessage = (event: MessageEvent<unknown>) => handleMessage(event.data);
  iframe.addEventListener("load", onLoad);
  timer = setTimeout(() => fail(READY_TIMEOUT_MESSAGE), options.readyTimeoutMs ?? READY_TIMEOUT_MS);

  return {
    send(message) {
      if (disposed) return;
      // Capped outbound as well as inbound. The frame drops what it cannot measure, and a parent
      // that posts something the frame will silently discard leaves a slot shimmering forever —
      // so the drop happens where the sender can still be held to account by a test.
      if (!isWithinSizeCap(message)) return;
      if (message.type === "render") armRenderTimeout(message.visualId);
      port1.postMessage(message);
    },
    loads() {
      return loads;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimer();
      for (const pending of renderTimers.values()) clearTimeout(pending);
      renderTimers.clear();
      iframe.removeEventListener("load", onLoad);
      port1.onmessage = null;
      port1.close();
    },
  };
}
