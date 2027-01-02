import { connect, type FrameWindow } from "./client";
import type { RawAuditReport } from "./report";

/**
 * A frame, its own document, and a real `MessageChannel` between them.
 *
 * Shared by `client.test.ts` and `client.audit.test.ts` rather than duplicated, and a `.testkit.ts`
 * rather than a `.test.ts` so both guards in this directory still scan it — `domSafety.test.ts` and
 * `importHygiene.test.ts` exclude only `*.test.ts`, and a helper that could quietly call a banned
 * sink is exactly the file that should not be exempt.
 *
 * Every case builds its own, because `connect` is once-per-document by design: sharing jsdom's
 * `window` would leak the listener and the boot id into the next case, which would then pass while
 * testing nothing.
 */

export const VISUAL_ID = "11111111-2222-4333-8444-555555555555";

export const SCENE = `S flat_vector hi
ico sun 22 18 sun 14
box sugar 128 40 26 12 "शर्करा" g`;

/** Stands in for the embedder, so `connect` can compare `event.source` against it by identity. */
export const EMBEDDER = { name: "parent" };

/** The origin `sceneDocument.ts` would write into the document, which `connect` then checks. */
export const EMBEDDER_ORIGIN = "https://app.test";

export interface Harness {
  win: FrameWindow & { __bbBoot?: number };
  doc: Document;
  received: Record<string, unknown>[];
  open: () => Promise<void>;
  /** Delivers a handshake claiming to come from `source`, for the identity check. */
  postFrom: (source: unknown, data: unknown, port: MessagePort, origin?: string) => void;
  send: (message: unknown) => Promise<void>;
  /**
   * Runs whatever animation frame is pending, at `now` milliseconds, and reports how many ran.
   *
   * By hand because jsdom has no `requestAnimationFrame` at all and no clock to drive one with, so
   * the driver's scheduling is only observable if the test owns the timestamps. A frame runs at most
   * once per call, which is also how a real rAF behaves.
   *
   * Async for the same reason `send` is: a tick that posts `render_error` needs the channel drained
   * before `received` has it, and a synchronous assertion would read the message before it arrived.
   */
  frame: (now: number) => Promise<number>;
  /** True while the clock is still asking for frames — how "stopped" is asserted. */
  isRunning: () => boolean;
}

export interface HarnessOptions {
  /** The report `RUNTIME_AUDIT_SCRIPT` would post; omitted means the script never evaluated. */
  audit?: RawAuditReport;
  width?: number;
  height?: number;
}

export function renderCommand(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "render",
    visualId: VISUAL_ID,
    scene: SCENE,
    preset: "flat_vector",
    lang: "hi",
    htmlLang: "hi-IN",
    dir: "ltr",
    fontFloorPx: 16,
    presets: ["flat_vector", "anim_2d"],
    langs: ["en", "hi"],
    ...overrides,
  };
}

/**
 * Drains the channel in both directions.
 *
 * Three turns, not one: a command takes a turn to reach the frame and its reply takes another, so a
 * single `setTimeout(0)` sees the render happen and misses the `rendered` that followed it — which
 * is how the first run of these files failed while the DOM assertions beside them passed.
 */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 3; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function auditStub(report: RawAuditReport): FrameWindow["__bbAudit"] {
  return (_floorPx, post) => post({ type: "audit", report });
}

export function harness(options: HarnessOptions = {}): Harness {
  const doc = document.implementation.createHTMLDocument("board");
  const channel = new MessageChannel();
  const received: Record<string, unknown>[] = [];
  let onMessage: ((event: MessageEvent<unknown>) => void) | null = null;
  const frames = new Map<number, (time: number) => void>();
  let nextFrameHandle = 1;

  const win: FrameWindow & { __bbBoot?: number } = {
    document: doc,
    performance: { now: () => 1, timeOrigin: 1_700_000_000_000 },
    innerWidth: options.width ?? 1280,
    innerHeight: options.height ?? 800,
    parent: EMBEDDER,
    addEventListener: (_type, handler) => {
      onMessage = handler;
    },
    requestAnimationFrame: (callback) => {
      const handle = nextFrameHandle;
      nextFrameHandle += 1;
      frames.set(handle, callback);
      return handle;
    },
    cancelAnimationFrame: (handle) => {
      frames.delete(handle);
    },
    ...(options.audit ? { __bbAudit: auditStub(options.audit) } : {}),
  };

  channel.port1.onmessage = (event: MessageEvent<unknown>) => {
    received.push(event.data as Record<string, unknown>);
  };
  channel.port1.start();

  return {
    win,
    doc,
    received,
    open: async () => {
      connect(win, EMBEDDER_ORIGIN);
      const handshake = {
        data: { type: "connect" },
        ports: [channel.port2],
        source: EMBEDDER,
        origin: EMBEDDER_ORIGIN,
      };
      onMessage?.(handshake as unknown as MessageEvent<unknown>);
      await settle();
    },
    postFrom: (source, data, port, origin = EMBEDDER_ORIGIN) => {
      onMessage?.({ data, ports: [port], source, origin } as unknown as MessageEvent<unknown>);
    },
    send: async (message: unknown) => {
      channel.port1.postMessage(message);
      await settle();
    },
    frame: async (now: number) => {
      // Drained before any callback runs, so a tick that asks for the next frame is not run again
      // inside this same call — which would be an unbounded loop rather than one frame.
      const pending = [...frames.values()];
      frames.clear();
      for (const callback of pending) callback(now);
      await settle();
      return pending.length;
    },
    isRunning: () => frames.size > 0,
  };
}
