import { afterEach, describe, expect, it, vi } from "vitest";
import { createBridge } from "./bridge";

type PostMessageCall = [unknown, string, Transferable[]];

/**
 * The audit half of the bridge protocol.
 *
 * Its own file because `bridge.test.ts` reached the 200-line limit; the handshake, the ready
 * path and the failure paths stay there.
 */

function mountIframe(): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  document.body.appendChild(iframe);
  return iframe;
}

function fireLoad(iframe: HTMLIFrameElement): { childPort: MessagePort } {
  const target = iframe.contentWindow;
  if (!target) throw new Error("jsdom iframe has no contentWindow");
  const spy = vi.spyOn(target, "postMessage").mockImplementation(() => undefined);
  iframe.dispatchEvent(new Event("load"));
  const call = spy.mock.calls[0] as unknown as PostMessageCall | undefined;
  return { childPort: call?.[2][0] as MessagePort };
}

/** Lets Node's MessagePort deliver queued messages without relying on (possibly faked) timers. */
async function settle(until: () => boolean = () => false): Promise<void> {
  for (let turn = 0; turn < 50 && !until(); turn += 1) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("the audit report", () => {
  const REPORT = {
    scale: 0.489,
    renderedNodes: 12,
    langAttribute: "en",
    texts: [{ text: "Sun", fontSizeUnits: 40, widthPx: 30, tofuWidthPx: 24 }],
  };

  /**
   * The trap this commit exists to avoid. `handleMessage` used to be "error, or else ready", so
   * ANY new message type would have marked the picture ready on arrival and swallowed its own
   * payload. An audit arriving before ready must do neither.
   */
  it("is delivered without being mistaken for ready", async () => {
    const iframe = mountIframe();
    const onReady = vi.fn();
    const onAudit = vi.fn();
    const bridge = createBridge(iframe, { onReady, onAudit });
    const { childPort } = fireLoad(iframe);

    childPort.postMessage({ type: "audit", report: REPORT });
    await settle(() => onAudit.mock.calls.length > 0);

    expect(onAudit).toHaveBeenCalledWith(REPORT);
    expect(onReady).not.toHaveBeenCalled();
    bridge.dispose();
    childPort.close();
  });

  /** A measured fault is a flawed picture, not a broken one: it must never fail the board. */
  it("never fails the picture", async () => {
    const iframe = mountIframe();
    const onError = vi.fn();
    const onAudit = vi.fn();
    const bridge = createBridge(iframe, { onError, onAudit });
    const { childPort } = fireLoad(iframe);

    childPort.postMessage({ type: "audit", report: { ...REPORT, renderedNodes: 0, texts: [] } });
    await settle(() => onAudit.mock.calls.length > 0);

    expect(onError).not.toHaveBeenCalled();
    bridge.dispose();
    childPort.close();
  });

  /** Both passes of §3.7 land, so the parent is not written assuming one report per picture. */
  it("may arrive more than once, and after ready", async () => {
    const iframe = mountIframe();
    const onReady = vi.fn();
    const onAudit = vi.fn();
    const bridge = createBridge(iframe, { onReady, onAudit });
    const { childPort } = fireLoad(iframe);

    childPort.postMessage({ type: "ready" });
    childPort.postMessage({ type: "audit", report: REPORT });
    childPort.postMessage({ type: "audit", report: REPORT });
    await settle(() => onAudit.mock.calls.length > 1);

    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onAudit).toHaveBeenCalledTimes(2);
    bridge.dispose();
    childPort.close();
  });

  it.each([
    ["a non-finite scale", { ...REPORT, scale: Number.POSITIVE_INFINITY }],
    ["a negative node count", { ...REPORT, renderedNodes: -1 }],
    ["more texts than the cap", { ...REPORT, texts: new Array(40).fill(REPORT.texts[0]) }],
    ["a missing field", { scale: 1, renderedNodes: 1 }],
  ])("is dropped for %s", async (_name, report) => {
    const iframe = mountIframe();
    const onAudit = vi.fn();
    const onReady = vi.fn();
    const bridge = createBridge(iframe, { onAudit, onReady });
    const { childPort } = fireLoad(iframe);

    childPort.postMessage({ type: "audit", report });
    await settle();

    expect(onAudit).not.toHaveBeenCalled();
    // And dropping it must not be mistaken for the picture being ready either.
    expect(onReady).not.toHaveBeenCalled();
    bridge.dispose();
    childPort.close();
  });
});
