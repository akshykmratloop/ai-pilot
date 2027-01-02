import type { HtmlBoardItem } from "@aipilot/protocol";
import { MAX_VISUAL_HTML_CHARS } from "@aipilot/protocol";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
import { Blackboard } from "./Blackboard";
import { createBridge, type Bridge, type BridgeOptions } from "./bridge";
import { TOO_LARGE_MESSAGE, rejectionFor } from "./prepareVisual";

vi.mock("./bridge", () => ({
  createBridge: vi.fn((): Bridge => ({ send: vi.fn(), loads: vi.fn(() => 1), dispose: vi.fn() })),
}));

const mockedCreateBridge = vi.mocked(createBridge);

function bridgeAt(index: number): { bridge: Bridge; options: BridgeOptions } {
  const result = mockedCreateBridge.mock.results[index];
  const call = mockedCreateBridge.mock.calls[index];
  if (!result || !call) throw new Error(`no bridge #${index}`);
  return { bridge: result.value as Bridge, options: call[1] };
}

const SVG_VISUAL: HtmlBoardItem = boardItem({ html: "<svg><circle r='4'/></svg>" });
const CANVAS_VISUAL: HtmlBoardItem = boardItem({
  visualId: VISUAL_IDS[1],
  stepIndex: 1,
  kind: "canvas",
  html: "<canvas></canvas><script>1</script>",
});
const THREE_VISUAL: HtmlBoardItem = boardItem({
  visualId: VISUAL_IDS[2],
  stepIndex: 2,
  kind: "three",
  html: "<script>new THREE.Scene()</script>",
});

function getIframe(container: HTMLElement): HTMLIFrameElement | null {
  return container.querySelector("iframe");
}

beforeEach(() => mockedCreateBridge.mockClear());
afterEach(() => cleanup());

describe("Blackboard rendering", () => {
  it("renders an empty board without an iframe when visual is null", () => {
    const { container, getByTestId } = render(<Blackboard visual={null} className="board" />);
    expect(getIframe(container)).toBeNull();
    expect(getByTestId("blackboard")).toHaveAttribute("data-state", "empty");
    expect(getByTestId("blackboard")).toHaveClass("board");
    expect(mockedCreateBridge).not.toHaveBeenCalled();
  });

  it("renders a locked-down iframe for a visual", () => {
    const { container } = render(<Blackboard visual={SVG_VISUAL} />);
    const iframe = getIframe(container);
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(iframe?.getAttribute("title")).toBe("Blackboard");
    expect(iframe?.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(iframe?.getAttribute("allow")).toBe("");
    expect(iframe?.getAttribute("loading")).toBe("eager");
    expect(iframe?.getAttribute("tabindex")).toBe("-1");
    expect(iframe?.getAttribute("src")).toBeNull();
    const srcdoc = iframe?.getAttribute("srcdoc") ?? "";
    expect(srcdoc.startsWith("<!doctype html>")).toBe(true);
    expect(srcdoc).toContain("Content-Security-Policy");
    expect(srcdoc).toContain('<circle r="4"></circle>');
    expect(mockedCreateBridge).toHaveBeenCalledTimes(1);
    expect(mockedCreateBridge.mock.calls[0]?.[0]).toBe(iframe);
  });

  it("points kind three at the vendored bundle on the current origin", () => {
    const { container } = render(<Blackboard visual={THREE_VISUAL} />);
    const srcdoc = getIframe(container)?.getAttribute("srcdoc") ?? "";
    const url = `${window.location.origin}/vendor/three.iife.js`;
    expect(srcdoc).toContain(`<script src="${url}"></script>`);
    expect(srcdoc).toContain(`script-src 'unsafe-inline' ${url};`);
  });

  it("keeps the sandbox free of every relaxing flag", () => {
    const { container } = render(<Blackboard visual={CANVAS_VISUAL} />);
    const sandbox = getIframe(container)?.getAttribute("sandbox") ?? "";
    for (const flag of [
      "allow-same-origin",
      "allow-popups",
      "allow-forms",
      "allow-modals",
      "allow-top-navigation",
    ]) {
      expect(sandbox).not.toContain(flag);
    }
  });
});

describe("Blackboard lifecycle", () => {
  it("remounts the iframe and bridge when the visual changes, not when it is merely re-rendered", () => {
    const { container, rerender } = render(<Blackboard visual={SVG_VISUAL} />);
    const first = getIframe(container);
    rerender(<Blackboard visual={{ ...SVG_VISUAL }} />);
    expect(getIframe(container)).toBe(first);
    expect(mockedCreateBridge).toHaveBeenCalledTimes(1);

    rerender(<Blackboard visual={CANVAS_VISUAL} />);
    const second = getIframe(container);
    expect(second).not.toBe(first);
    expect(second?.getAttribute("srcdoc")).toContain("<canvas></canvas>");
    expect(bridgeAt(0).bridge.dispose).toHaveBeenCalledTimes(1);
    expect(mockedCreateBridge).toHaveBeenCalledTimes(2);
  });

  /**
   * A repair reuses the id with new HTML — that is what makes it the same picture. Keying the
   * frame on the id alone would leave the crashed output mounted and nothing would look fixed.
   */
  it("remounts the iframe when a repair redraws the same picture", () => {
    const { container, rerender } = render(<Blackboard visual={SVG_VISUAL} />);
    const first = getIframe(container);
    const repaired: HtmlBoardItem = {
      ...SVG_VISUAL,
      body: { ...SVG_VISUAL.body, html: "<svg><rect width='2'/></svg>" },
    };

    rerender(<Blackboard visual={repaired} />);

    const second = getIframe(container);
    expect(second).not.toBe(first);
    expect(second?.getAttribute("srcdoc")).toContain("rect");
    expect(mockedCreateBridge).toHaveBeenCalledTimes(2);
  });

  it("disposes the bridge on unmount and when the visual becomes null", () => {
    const { rerender, unmount } = render(<Blackboard visual={SVG_VISUAL} />);
    rerender(<Blackboard visual={null} />);
    expect(bridgeAt(0).bridge.dispose).toHaveBeenCalledTimes(1);
    rerender(<Blackboard visual={SVG_VISUAL} />);
    unmount();
    expect(bridgeAt(1).bridge.dispose).toHaveBeenCalledTimes(1);
  });

  it("forwards the paused prop as pause/resume messages", () => {
    const { rerender } = render(<Blackboard visual={SVG_VISUAL} />);
    const { bridge } = bridgeAt(0);
    const sent = vi.mocked(bridge.send);
    expect(sent).not.toHaveBeenCalledWith({ type: "pause" });
    rerender(<Blackboard visual={SVG_VISUAL} paused />);
    expect(sent).toHaveBeenLastCalledWith({ type: "pause" });
    rerender(<Blackboard visual={SVG_VISUAL} paused={false} />);
    expect(sent).toHaveBeenLastCalledWith({ type: "resume" });
  });

  it("pauses a visual that mounts while already paused", () => {
    render(<Blackboard visual={SVG_VISUAL} paused />);
    expect(vi.mocked(bridgeAt(0).bridge.send)).toHaveBeenCalledWith({ type: "pause" });
  });

  it("reports runtime errors from the bridge through the latest onRuntimeError", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Blackboard visual={SVG_VISUAL} onRuntimeError={first} />);
    rerender(<Blackboard visual={SVG_VISUAL} onRuntimeError={second} />);
    bridgeAt(0).options.onError?.("The picture broke");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith("The picture broke");
  });

  /**
   * The guard stays; the callback is gone.
   *
   * `onRuntimeError` is for faults the sandbox reports over the bridge — events. An oversized
   * document is a synchronous property of the prop, and `BlackboardStage` now reads it with
   * `rejectionFor` before mounting this component, so the board has nobody to tell. What it must
   * still do is refuse to build a srcdoc for it, which is what this asserts.
   */
  it("refuses to mount an oversized visual, and tells no one", () => {
    const onRuntimeError = vi.fn();
    const huge: HtmlBoardItem = boardItem({
      visualId: VISUAL_IDS[3],
      stepIndex: 3,
      html: "x".repeat(MAX_VISUAL_HTML_CHARS + 1),
    });
    const { container, rerender, getByTestId } = render(
      <Blackboard visual={huge} onRuntimeError={onRuntimeError} />,
    );
    expect(getIframe(container)).toBeNull();
    expect(getByTestId("blackboard")).toHaveAttribute("data-state", "rejected");
    expect(mockedCreateBridge).not.toHaveBeenCalled();
    rerender(<Blackboard visual={huge} onRuntimeError={onRuntimeError} paused />);
    expect(onRuntimeError).not.toHaveBeenCalled();
  });

  /**
   * The boundary is the reason the rejection above is unreachable in practice: the same constant
   * caps `HtmlVisualSchema.html`, and `lib/sse/stream.ts` validates every frame against
   * `LessonEventSchema`, so an over-long document never becomes a `BoardItem`. If that ever stops
   * being true the guard becomes live again, which is why it is kept rather than deleted.
   */
  it("accepts a visual at exactly the cap, which is what makes the wire the first gate", () => {
    const atCap: HtmlBoardItem = boardItem({
      visualId: VISUAL_IDS[3],
      stepIndex: 3,
      html: `<svg>${"x".repeat(MAX_VISUAL_HTML_CHARS - 11)}</svg>`,
    });
    expect(rejectionFor(atCap)).toBeNull();
    expect(rejectionFor({ ...atCap, body: { ...atCap.body, html: `${atCap.body.html}x` } })).toBe(
      TOO_LARGE_MESSAGE,
    );
  });
});
