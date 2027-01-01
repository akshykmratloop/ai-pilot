import { parseChildMessage, type AuditReport, type ParentMessage } from "./messages";

export const READY_TIMEOUT_MS = 8_000;
export const READY_TIMEOUT_MESSAGE = "The picture took too long to draw";
export const FRAME_UNAVAILABLE_MESSAGE = "The blackboard frame could not start";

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
  readyTimeoutMs?: number;
}

export interface Bridge {
  send(message: ParentMessage): void;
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
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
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

  port1.onmessage = (event: MessageEvent<unknown>) => handleMessage(event.data);
  iframe.addEventListener("load", connect);
  timer = setTimeout(() => fail(READY_TIMEOUT_MESSAGE), options.readyTimeoutMs ?? READY_TIMEOUT_MS);

  return {
    send(message) {
      if (disposed) return;
      port1.postMessage(message);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimer();
      iframe.removeEventListener("load", connect);
      port1.onmessage = null;
      port1.close();
    },
  };
}
