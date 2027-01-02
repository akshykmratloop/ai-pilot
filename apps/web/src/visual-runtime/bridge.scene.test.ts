import { afterEach, describe, expect, it, vi } from "vitest";
import { RENDER_TIMEOUT_CODE, createBridge, type Bridge, type BridgeOptions } from "./bridge";
import { MAX_BRIDGE_MESSAGE_BYTES, type ParentMessage } from "./messages";

type PostMessageCall = [unknown, string, Transferable[]];

/**
 * The bridge's scene-path semantics: per-`visualId` results, a per-scene deadline, and the
 * outbound size cap.
 *
 * The property under test throughout is that ONE scene failing is one slot failing. `fail()`
 * latches by design — right for "the frame never booted", wrong for "step 3 did not draw", because
 * a latched bridge would show a fallback card for every later step of the class too.
 *
 * Real channel, real replies, short deadlines: the timers here are small real ones rather than fake
 * ones, because `bridge.audit.test.ts` established that Node's MessagePort delivery and faked
 * timers do not mix, and the thing being tested is the interaction between the two.
 */

const VISUAL_ID = "11111111-2222-4333-8444-555555555555";
const OTHER_ID = "22222222-3333-4444-8555-666666666666";
const RENDER_DEADLINE_MS = 20;

function renderMessage(visualId = VISUAL_ID, scene = "S flat_vector en"): ParentMessage {
  return {
    type: "render",
    visualId,
    scene,
    preset: "flat_vector",
    lang: "en",
    htmlLang: "en",
    dir: "ltr",
    fontFloorPx: 16,
    presets: ["flat_vector"],
    langs: ["en"],
  };
}

interface Fixture {
  bridge: Bridge;
  iframe: HTMLIFrameElement;
  childPort: MessagePort;
  onRendered: ReturnType<typeof vi.fn>;
  onRenderError: ReturnType<typeof vi.fn>;
  onError: ReturnType<typeof vi.fn>;
}

/**
 * A booted bridge with the child's end of the port in hand.
 *
 * `readyTimeoutMs` is set far above every deadline in this file: the boot timeout is a different
 * guard with a different subject, and leaving it at its default made the first version of these
 * tests fail on it instead of on what they were asserting.
 */
function fixture(overrides: BridgeOptions = {}): Fixture {
  const iframe = document.createElement("iframe");
  document.body.appendChild(iframe);
  const onRendered = vi.fn();
  const onRenderError = vi.fn();
  const onError = vi.fn();
  const bridge = createBridge(iframe, {
    onRendered,
    onRenderError,
    onError,
    readyTimeoutMs: 60_000,
    renderTimeoutMs: RENDER_DEADLINE_MS,
    ...overrides,
  });

  const target = iframe.contentWindow;
  if (!target) throw new Error("jsdom iframe has no contentWindow");
  const spy = vi.spyOn(target, "postMessage").mockImplementation(() => undefined);
  iframe.dispatchEvent(new Event("load"));
  const call = spy.mock.calls[0] as unknown as PostMessageCall | undefined;
  const childPort = call?.[2][0] as MessagePort;

  return { bridge, iframe, childPort, onRendered, onRenderError, onError };
}

/** Lets Node's MessagePort deliver queued messages; mirrors `bridge.audit.test.ts`. */
async function settle(until: () => boolean = () => false): Promise<void> {
  for (let turn = 0; turn < 50 && !until(); turn += 1) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

const afterDeadline = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, RENDER_DEADLINE_MS * 3));

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("a scene that comes back", () => {
  it("reports rendered for its own visualId", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage());
    frame.childPort.postMessage({ type: "rendered", visualId: VISUAL_ID, ms: 12 });
    await settle(() => frame.onRendered.mock.calls.length > 0);
    expect(frame.onRendered).toHaveBeenCalledWith(VISUAL_ID, 12);
  });

  it("cancels its deadline, so a drawn picture is never also reported late", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage());
    frame.childPort.postMessage({ type: "rendered", visualId: VISUAL_ID, ms: 5 });
    await settle(() => frame.onRendered.mock.calls.length > 0);
    await afterDeadline();
    expect(frame.onRenderError).not.toHaveBeenCalled();
  });

  it("reports a render_error without failing the board", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage());
    frame.childPort.postMessage({
      type: "render_error",
      visualId: VISUAL_ID,
      line: 4,
      code: "unknown_command",
    });
    await settle(() => frame.onRenderError.mock.calls.length > 0);
    expect(frame.onRenderError).toHaveBeenCalledWith(VISUAL_ID, 4, "unknown_command");
    // The board survives: a latched bridge here would mean a fallback card for the whole class.
    expect(frame.onError).not.toHaveBeenCalled();
  });

  it("keeps reporting for later scenes, because nothing latched", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage(VISUAL_ID));
    frame.childPort.postMessage({
      type: "render_error",
      visualId: VISUAL_ID,
      line: 1,
      code: "bad_header",
    });
    await settle(() => frame.onRenderError.mock.calls.length > 0);

    frame.bridge.send(renderMessage(OTHER_ID));
    frame.childPort.postMessage({ type: "rendered", visualId: OTHER_ID, ms: 9 });
    await settle(() => frame.onRendered.mock.calls.length > 0);
    expect(frame.onRendered).toHaveBeenCalledWith(OTHER_ID, 9);
  });
});

describe("a scene that never comes back", () => {
  it("fails that slot only", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage());
    await afterDeadline();
    expect(frame.onRenderError).toHaveBeenCalledWith(VISUAL_ID, 0, RENDER_TIMEOUT_CODE);
    expect(frame.onError).not.toHaveBeenCalled();
  });

  it("does not take a later scene's deadline with it", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage(VISUAL_ID));
    frame.bridge.send(renderMessage(OTHER_ID));
    frame.childPort.postMessage({ type: "rendered", visualId: OTHER_ID, ms: 3 });
    await settle(() => frame.onRendered.mock.calls.length > 0);
    await afterDeadline();

    expect(frame.onRenderError).toHaveBeenCalledWith(VISUAL_ID, 0, RENDER_TIMEOUT_CODE);
    expect(frame.onRenderError).toHaveBeenCalledTimes(1);
  });

  it("stops reporting once the class is over", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage());
    frame.bridge.dispose();
    await afterDeadline();
    expect(frame.onRenderError).not.toHaveBeenCalled();
  });
});

describe("the outbound size cap", () => {
  it("drops a message the frame would refuse", () => {
    const frame = fixture();
    const posted = vi.spyOn(MessagePort.prototype, "postMessage");
    frame.bridge.send(renderMessage(VISUAL_ID, "x".repeat(MAX_BRIDGE_MESSAGE_BYTES)));
    expect(posted).not.toHaveBeenCalled();
  });

  it("arms no deadline for a message it refused to send", async () => {
    // Otherwise a dropped render times out and marks a slot failed that was never attempted — the
    // right outcome for the slot, by the wrong route, and impossible to trace back.
    const frame = fixture();
    frame.bridge.send(renderMessage(VISUAL_ID, "x".repeat(MAX_BRIDGE_MESSAGE_BYTES)));
    await afterDeadline();
    expect(frame.onRenderError).not.toHaveBeenCalled();
  });

  it("sends the largest legitimate Hindi scene", async () => {
    const frame = fixture();
    frame.bridge.send(renderMessage(VISUAL_ID, "क".repeat(6_000)));
    frame.childPort.postMessage({ type: "rendered", visualId: VISUAL_ID, ms: 7 });
    await settle(() => frame.onRendered.mock.calls.length > 0);
    expect(frame.onRendered).toHaveBeenCalledWith(VISUAL_ID, 7);
  });
});

describe("the load count", () => {
  it("counts every load of the element, which a remount increments", () => {
    const frame = fixture();
    expect(frame.bridge.loads()).toBe(1);
    expect(frame.iframe.dataset.boardLoads).toBe("1");

    frame.iframe.dispatchEvent(new Event("load"));
    expect(frame.bridge.loads()).toBe(2);
    expect(frame.iframe.dataset.boardLoads).toBe("2");
  });
});
