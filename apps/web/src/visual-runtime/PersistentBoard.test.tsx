import { LANGUAGES, type LangCode, type SceneBoardItem } from "@aipilot/protocol";
import { act, cleanup, render, type RenderResult } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VISUAL_IDS, sceneItem } from "@/test/board.testkit";
import { PersistentBoard } from "./PersistentBoard";
import { createBridge, type Bridge, type BridgeOptions } from "./bridge";
import type { ParentMessage } from "./messages";

vi.mock("./bridge", () => ({
  createBridge: vi.fn((): Bridge => ({ send: vi.fn(), loads: vi.fn(() => 1), dispose: vi.fn() })),
}));

const mockedCreateBridge = vi.mocked(createBridge);

/**
 * The persistent frame as the stage sees it.
 *
 * The bridge is mocked, so every assertion here is about WHAT the parent decided to send. The
 * transport is `bridge.scene.test.ts`'s subject and the frame's own side is
 * `frame/client.test.ts`'s — keeping the three apart is what stops a "board works" test that only
 * proves three mocks agree with each other.
 */

function sent(): ParentMessage[] {
  const bridge = mockedCreateBridge.mock.results[0]?.value as Bridge | undefined;
  const send = bridge?.send as unknown as ReturnType<typeof vi.fn> | undefined;
  return (send?.mock.calls ?? []).map((call) => call[0] as ParentMessage);
}

function renders(): Extract<ParentMessage, { type: "render" }>[] {
  return sent().filter(
    (message): message is Extract<ParentMessage, { type: "render" }> => message.type === "render",
  );
}

function bridgeOptions(): BridgeOptions {
  return mockedCreateBridge.mock.calls[0]?.[1] as BridgeOptions;
}

function frameIn(view: RenderResult): HTMLIFrameElement {
  const iframe = view.container.querySelector("iframe");
  if (!iframe) throw new Error("the persistent frame was not rendered");
  return iframe;
}

function mount(
  item: SceneBoardItem | null,
  extra: {
    lang?: LangCode;
    lessonId?: string;
    paused?: boolean;
    visible?: boolean;
    cueSentence?: number;
  } = {},
): RenderResult {
  const { lang = "en", lessonId = "lesson-a", ...rest } = extra;
  return render(
    <PersistentBoard item={item} level="primary" lang={lang} lessonId={lessonId} {...rest} />,
  );
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
});

afterEach(() => {
  // Explicit, because `vitest.config.ts` sets `globals: false`, so Testing Library never registers
  // its own cleanup hook — without this every later query in the file sees the earlier renders.
  cleanup();
  vi.clearAllMocks();
});

describe("the frame itself", () => {
  it("mounts one iframe whose document carries no picture", () => {
    const srcDoc = frameIn(mount(null)).getAttribute("srcdoc") ?? "";
    expect(srcDoc).toContain("<body></body>");
    expect(srcDoc).toContain("Content-Security-Policy");
  });

  it("is sandboxed with scripts only, never same-origin", () => {
    expect(frameIn(mount(null)).getAttribute("sandbox")).toBe("allow-scripts");
  });

  it("stays mounted and hidden while another renderer owns the box", () => {
    // The commonest mixed case: an answer visual or a repair arrives as HTML mid-class. Unmounting
    // here would reboot the board for it, which is the failure this whole slice removes.
    const view = mount(null, { visible: false });
    expect(frameIn(view)).toBeTruthy();
    expect(view.getByTestId("persistent-board").style.display).toBe("none");
  });
});

describe("drawing a scene", () => {
  it("sends the text, the preset and the registry's language attributes", () => {
    mount(sceneItem({ lang: "hi" }));
    expect(renders()[0]).toMatchObject({
      type: "render",
      visualId: VISUAL_IDS[0],
      preset: "flat_vector",
      lang: "hi",
      // From the registry, which is regional on purpose: a bare "hi" would downgrade the attribute
      // the document opens with, and R13 reads that attribute.
      htmlLang: LANGUAGES.hi.htmlLang,
      dir: LANGUAGES.hi.dir,
    });
  });

  it("sends the Devanagari floor for a Hindi scene inside an English lesson", () => {
    // Matras need the extra height (R4: +2 px), and a lesson in English can still show a Hindi
    // answer visual. Reading the floor off the lesson would make that label legal and unreadable.
    mount(sceneItem({ lang: "hi" }), { lang: "en" });
    expect(renders()[0]?.fontFloorPx).toBe(16);
  });

  it("sends the Latin floor for an English scene", () => {
    mount(sceneItem({ lang: "en" }), { lang: "en" });
    expect(renders()[0]?.fontFloorPx).toBe(14);
  });

  it("does not redraw the same picture when the component re-renders", () => {
    const item = sceneItem();
    const view = mount(item);
    view.rerender(<PersistentBoard item={item} level="primary" lang="en" lessonId="lesson-a" />);
    expect(renders()).toHaveLength(1);
  });

  it("draws the next picture without remounting the frame", () => {
    const view = mount(sceneItem());
    const before = frameIn(view);
    view.rerender(
      <PersistentBoard
        item={sceneItem({ visualId: VISUAL_IDS[1], stepIndex: 1 })}
        level="primary"
        lang="en"
        lessonId="lesson-a"
      />,
    );
    expect(renders()).toHaveLength(2);
    // Identity, not presence: a remount creates a second element and reloads `srcdoc`, and a
    // `querySelector` would happily find the replacement.
    expect(frameIn(view)).toBe(before);
    expect(mockedCreateBridge).toHaveBeenCalledTimes(1);
  });
});

describe("a slot's state is the slot's, not the board's", () => {
  it("shows pending until the frame answers, then ready", () => {
    const view = mount(sceneItem());
    expect(view.getByTestId("persistent-board").dataset.state).toBe("pending");

    act(() => bridgeOptions().onRendered?.(VISUAL_IDS[0], 12));
    expect(view.getByTestId("persistent-board").dataset.state).toBe("ready");
  });

  it("marks only the failed slot, and the board keeps its frame", () => {
    const view = mount(sceneItem());
    act(() => bridgeOptions().onRenderError?.(VISUAL_IDS[0], 3, "unknown_command"));
    expect(view.getByTestId("persistent-board").dataset.state).toBe("failed");
    expect(frameIn(view)).toBeTruthy();
  });
});

describe("pause and reduced motion", () => {
  it("sends pause and resume rather than rebuilding anything", () => {
    const view = mount(sceneItem(), { paused: true });
    expect(sent()).toContainEqual({ type: "pause" });

    view.rerender(
      <PersistentBoard
        item={sceneItem()}
        level="primary"
        lang="en"
        lessonId="lesson-a"
        paused={false}
      />,
    );
    expect(sent()).toContainEqual({ type: "resume" });
  });

  it("sends the reduced-motion flag from the media query on mount", () => {
    // F6, and §3.8 puts the WIRE in 1.8a explicitly rather than in 2.5. What will READ the flag is
    // slice 2b's tween core; this slice owes the wire and says so.
    mount(null);
    expect(sent()).toContainEqual({ type: "reduced_motion", on: false });
  });
});

/**
 * The cue is re-sent after every draw, and that is the behaviour rather than a side effect.
 *
 * The clock is per render, and narration does not wait for the picture (`usePlayer.ts:94-96`): the
 * B-targets put a scene seconds after sentence 0 begins, so a cue sent only when `cueSentence`
 * CHANGES would reach a clock that no longer exists and the new board's `@s0`..`@s2` verbs would
 * never run — on essentially every picture, which is the single thing the 1.8a rubric's "cue order
 * sensible" line measures.
 */
describe("sentence cues", () => {
  function cues(): number[] {
    return sent()
      .filter((message) => message.type === "cue")
      .map((message) => message.index);
  }

  it("sends nothing at all while no sentence is being spoken", () => {
    mount(sceneItem(), { cueSentence: -1 });
    expect(cues()).toEqual([]);
  });

  it("sends the current sentence straight after the draw, in that order", () => {
    mount(sceneItem(), { cueSentence: 2 });
    const types = sent().map((message) => message.type);
    expect(types.indexOf("render")).toBeGreaterThanOrEqual(0);
    expect(types.indexOf("cue")).toBeGreaterThan(types.indexOf("render"));
    expect(cues()).toEqual([2]);
  });

  it("re-sends the same sentence to a NEW board, which is the whole point", () => {
    // The defect this guards: the clock is per render, so a picture that lands mid-sentence gets a
    // clock that has been told nothing. Without the re-send its `@s0`..`@s2` verbs never run — and
    // a scene arriving two sentences in is the normal case, not an edge.
    const view = mount(sceneItem({ visualId: VISUAL_IDS[0] }), { cueSentence: 2 });
    expect(cues()).toEqual([2]);

    view.rerender(
      <PersistentBoard
        item={sceneItem({ visualId: VISUAL_IDS[1], stepIndex: 1 })}
        level="primary"
        lang="en"
        lessonId="lesson-a"
        cueSentence={2}
      />,
    );
    expect(cues()).toEqual([2, 2]);
  });

  it("keeps sending as the narration advances", () => {
    const view = mount(sceneItem(), { cueSentence: 0 });
    view.rerender(
      <PersistentBoard
        item={sceneItem()}
        level="primary"
        lang="en"
        lessonId="lesson-a"
        cueSentence={1}
      />,
    );
    expect(cues()).toEqual([0, 1]);
  });
});
