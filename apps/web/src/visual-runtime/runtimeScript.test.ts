import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { RUNTIME_SCRIPT } from "./runtimeScript";

/**
 * Executes the runtime against this test file's own jsdom window (Vitest isolates files, so
 * the patched globals never leak). The parent is simulated with a fake MessagePort.
 */
interface FakePort {
  postMessage: ReturnType<typeof vi.fn>;
  onmessage: ((event: { data: unknown }) => void) | null;
}

function makePort(): FakePort {
  return { postMessage: vi.fn(), onmessage: null };
}

function handshake(port: FakePort, source: unknown = window): void {
  const event = new MessageEvent("message", { data: { type: "connect" } });
  Object.defineProperty(event, "source", { value: source });
  Object.defineProperty(event, "ports", { value: [port] });
  window.dispatchEvent(event);
}

function sendToChild(port: FakePort, data: unknown): void {
  port.onmessage?.({ data });
}

const nativeNow = performance.now;
const nativeRaf = window.requestAnimationFrame;
const port = makePort();

beforeAll(() => {
  new Function(RUNTIME_SCRIPT)();
  if (document.readyState !== "complete") window.dispatchEvent(new Event("load"));
});

afterAll(() => {
  performance.now = nativeNow;
  window.requestAnimationFrame = nativeRaf;
});

describe("runtime handshake", () => {
  it("ignores a port offered by anything other than the parent window", async () => {
    const stranger = makePort();
    handshake(stranger, {});
    await vi.waitFor(() => expect(port.postMessage).not.toHaveBeenCalled(), { timeout: 100 });
    expect(stranger.onmessage).toBeNull();
  });

  it("adopts the first parent port and flushes the queued ready message", async () => {
    handshake(port);
    await vi.waitFor(() => expect(port.postMessage).toHaveBeenCalledWith({ type: "ready" }));
    expect(
      port.postMessage.mock.calls.filter(([m]) => (m as { type: string }).type === "ready"),
    ).toHaveLength(1);
    expect(typeof port.onmessage).toBe("function");
  });

  it("ignores every later port offer", () => {
    const second = makePort();
    handshake(second);
    expect(second.onmessage).toBeNull();
    window.dispatchEvent(new ErrorEvent("error", { message: "after-second-offer" }));
    expect(second.postMessage).not.toHaveBeenCalled();
    expect(port.postMessage).toHaveBeenCalledWith({ type: "error", message: "after-second-offer" });
  });
});

describe("runtime error reporting", () => {
  it("reports uncaught errors, preferring the Error object's message", () => {
    window.dispatchEvent(
      new ErrorEvent("error", { message: "fallback", error: new Error("real message") }),
    );
    expect(port.postMessage).toHaveBeenCalledWith({ type: "error", message: "real message" });
  });

  it("reports unhandled promise rejections", () => {
    const event = new Event("unhandledrejection");
    Object.defineProperty(event, "reason", { value: new Error("rejected") });
    window.dispatchEvent(event);
    expect(port.postMessage).toHaveBeenCalledWith({ type: "error", message: "rejected" });
  });

  it("truncates error text to 300 characters", () => {
    window.dispatchEvent(new ErrorEvent("error", { message: "x".repeat(1_000) }));
    expect(port.postMessage).toHaveBeenCalledWith({ type: "error", message: "x".repeat(300) });
  });
});

describe("runtime pause and resume", () => {
  it("toggles the paused class, pauses SVG timelines and holds animation frames", async () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const pauseSpy = vi.fn();
    const unpauseSpy = vi.fn();
    Object.assign(svg, { pauseAnimations: pauseSpy, unpauseAnimations: unpauseSpy });

    sendToChild(port, { type: "pause" });
    expect(document.documentElement.classList.contains("bb-paused")).toBe(true);
    expect(pauseSpy).toHaveBeenCalledTimes(1);

    const frame = vi.fn();
    const id = window.requestAnimationFrame(frame);
    expect(id).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(frame).not.toHaveBeenCalled();

    sendToChild(port, { type: "resume" });
    expect(document.documentElement.classList.contains("bb-paused")).toBe(false);
    expect(unpauseSpy).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(frame).toHaveBeenCalledTimes(1));
    expect(typeof frame.mock.calls[0]?.[0]).toBe("number");
    svg.remove();
  });

  it("cancels held frames and keeps the virtual clock from jumping over a pause", async () => {
    sendToChild(port, { type: "pause" });
    const cancelled = vi.fn();
    window.cancelAnimationFrame(window.requestAnimationFrame(cancelled));
    const frozenA = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 30));
    const frozenB = performance.now();
    expect(frozenB).toBe(frozenA);

    sendToChild(port, { type: "resume" });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(cancelled).not.toHaveBeenCalled();
    const resumed = performance.now();
    expect(resumed).toBeGreaterThan(frozenB);
    expect(resumed - frozenB).toBeLessThan(500);
    expect(nativeNow.call(performance) - resumed).toBeGreaterThanOrEqual(25);
  });

  it("ignores malformed parent messages", () => {
    sendToChild(port, { type: "resume" });
    expect(() => {
      sendToChild(port, null);
      sendToChild(port, "pause");
      sendToChild(port, { type: "explode" });
    }).not.toThrow();
    expect(document.documentElement.classList.contains("bb-paused")).toBe(false);
  });
});
