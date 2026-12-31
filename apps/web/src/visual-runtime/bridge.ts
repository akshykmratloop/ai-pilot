import { parseChildMessage, type ParentMessage } from "./messages";

export const READY_TIMEOUT_MS = 8_000;
export const READY_TIMEOUT_MESSAGE = "The picture took too long to draw";
export const FRAME_UNAVAILABLE_MESSAGE = "The blackboard frame could not start";

export interface BridgeOptions {
  onReady?: () => void;
  /** Called at most once per bridge. The text is untrusted: render it as plain text only. */
  onError?: (message: string) => void;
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

  const handleMessage = (data: unknown): void => {
    if (disposed) return;
    const message = parseChildMessage(data);
    if (message === null) return;
    if (message.type === "error") {
      fail(message.message);
      return;
    }
    if (ready) return;
    ready = true;
    clearTimer();
    options.onReady?.();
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
