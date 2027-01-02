import { LANGUAGES, STYLE_IDS } from "@aipilot/protocol";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseCommand } from "@/board-engine/frame/validate";
import { VISUAL_IDS, sceneItem } from "@/test/board.testkit";
import { MAX_SENTENCE_CUE, ParentMessageSchema, type ParentMessage } from "./messages";
import { createBridge, type Bridge } from "./bridge";
import { useBoardStack } from "./useBoardStack";

vi.mock("./bridge", () => ({
  createBridge: vi.fn((): Bridge => ({ send: vi.fn(), loads: vi.fn(() => 1), dispose: vi.fn() })),
}));

/**
 * The two validators on either side of the bridge, made to agree.
 *
 * **This test exists because its absence cost a whole Playwright run.** `messages.ts` (Zod, parent)
 * and `frame/validate.ts` (hand-written, child) describe the same `render` message, and nothing
 * compared them: the parent's schema had no `presets`/`langs`, the child's validator required both,
 * so every scene the parent sent was dropped inside the frame — silently, because dropping rather
 * than throwing is the child's deliberate policy. Sixty-one unit tests were green throughout.
 *
 * They could not see it. `PersistentBoard.test.tsx` mocks the bridge, so it asserts what the parent
 * DECIDED to send. `frame/client.test.ts` builds its input from `client.testkit.ts`, so it asserts
 * what the child CAN accept. Each side tested against its own idea of the message.
 *
 * So the message here comes from the real producer — the hook, through the mocked transport — and
 * goes into the real consumer. Neither side's fixture is involved.
 */

function sentByDraw(item = sceneItem({ lang: "hi" })): ParentMessage {
  const { result } = renderHook(() =>
    useBoardStack({ level: "primary", lang: "en", lessonId: "lesson-a" }),
  );
  result.current.attach(document.createElement("iframe"));
  result.current.draw(item);

  const bridge = vi.mocked(createBridge).mock.results[0]?.value as Bridge;
  const send = bridge.send as unknown as ReturnType<typeof vi.fn>;
  const message = send.mock.calls.at(-1)?.[0] as ParentMessage | undefined;
  if (!message) throw new Error("draw() sent nothing");
  return message;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("the render message the parent actually sends", () => {
  it("satisfies the parent's own schema", () => {
    expect(ParentMessageSchema.safeParse(sentByDraw()).success).toBe(true);
  });

  /** The assertion that was missing. `parseCommand` returning null IS the silent blank board. */
  it("is accepted by the frame's hand validator, field for field", () => {
    const command = parseCommand(sentByDraw());
    expect(command).not.toBeNull();
    expect(command).toMatchObject({
      type: "render",
      preset: "flat_vector",
      lang: "hi",
      htmlLang: LANGUAGES.hi.htmlLang,
      dir: LANGUAGES.hi.dir,
      fontFloorPx: 16,
    });
  });

  it("carries the catalog the parser judges a scene's own header against", () => {
    const command = parseCommand(sentByDraw());
    if (command?.type !== "render") throw new Error("not a render command");
    // The whole catalog, not a subset: a model may write any style id into an `S` line, and a
    // preset missing from this list is a scene the parser skips the header of.
    expect(command.presets).toEqual([...STYLE_IDS]);
    expect(command.langs).toEqual(["en", "hi"]);
  });

  /* Both sides bound the catalog; neither may accept a list the other drops. */
  it("uses a catalog inside the bound both validators hold", () => {
    expect(STYLE_IDS.length).toBeLessThanOrEqual(64);
  });
});

/**
 * The ordering the first Playwright run exposed, pinned where a unit test can see it.
 *
 * `PersistentBoard` mounts its iframe behind `useIsClient`, which returns `false` for the hydration
 * render and `true` straight after — so in a real browser the ref callback that creates the bridge
 * arrives one commit AFTER the effect that draws the opening scene. No client-only render can
 * reproduce that, so the order is forced by hand here: `draw` before `attach`, which is exactly what
 * hydration does.
 */
describe("a scene asked for before the frame exists", () => {
  it("reaches the frame once it attaches, instead of being dropped", () => {
    const { result } = renderHook(() =>
      useBoardStack({ level: "primary", lang: "en", lessonId: "lesson-a" }),
    );

    result.current.draw(sceneItem({ lang: "hi" }));
    result.current.attach(document.createElement("iframe"));

    const bridge = vi.mocked(createBridge).mock.results[0]?.value as Bridge;
    const send = bridge.send as unknown as ReturnType<typeof vi.fn>;
    const renders = send.mock.calls
      .map((call) => call[0] as ParentMessage)
      .filter((message) => message.type === "render");
    expect(renders).toHaveLength(1);
    expect(parseCommand(renders[0])).not.toBeNull();
  });

  it("replays in the order it was asked for, so a later scene still wins", () => {
    const { result } = renderHook(() =>
      useBoardStack({ level: "primary", lang: "en", lessonId: "lesson-a" }),
    );

    result.current.setPaused(true);
    result.current.draw(sceneItem({ visualId: VISUAL_IDS[0] }));
    result.current.draw(sceneItem({ visualId: VISUAL_IDS[1], stepIndex: 1 }));
    result.current.attach(document.createElement("iframe"));

    const bridge = vi.mocked(createBridge).mock.results[0]?.value as Bridge;
    const send = bridge.send as unknown as ReturnType<typeof vi.fn>;
    // `reduced_motion` leads because the hook posts it from a mount effect — which is the same
    // window, so the queue rescues F6's flag as well as the opening scene. Before the queue both
    // were lost, and the flag silently: nothing reads it until slice 2b's tween core.
    const sent = send.mock.calls.map((call) => call[0] as ParentMessage);
    expect(sent.map((message) => message.type)).toEqual([
      "reduced_motion",
      "pause",
      "render",
      "render",
    ]);
    expect(sent.filter((message) => message.type === "render").map((message) => message.visualId)) //
      .toEqual([VISUAL_IDS[0], VISUAL_IDS[1]]);
  });
});

/**
 * The cue message, the same way: the real producer's output into the real consumer.
 *
 * The plan asked for an OUT-OF-RANGE case alongside the valid one, and the reason is this file's
 * whole history: a test that only sends a number both sides accept passes while proving nothing
 * about the boundary, and the boundary is where the two validators last disagreed. The index also
 * has no schema cleanup step to hide behind — it is a raw number straight from a caption index.
 */
describe("the cue message the parent actually sends", () => {
  function sentByCue(index: number): ParentMessage {
    const { result } = renderHook(() =>
      useBoardStack({ level: "primary", lang: "en", lessonId: "lesson-a" }),
    );
    result.current.attach(document.createElement("iframe"));
    result.current.cue(index);

    const bridge = vi.mocked(createBridge).mock.results[0]?.value as Bridge;
    const send = bridge.send as unknown as ReturnType<typeof vi.fn>;
    const message = send.mock.calls.at(-1)?.[0] as ParentMessage | undefined;
    if (!message) throw new Error("cue() sent nothing");
    return message;
  }

  it("is accepted by both validators for an index inside the engine's range", () => {
    const message = sentByCue(2);
    expect(ParentMessageSchema.safeParse(message).success).toBe(true);
    expect(parseCommand(message)).toEqual({ type: "cue", index: 2 });
  });

  it("is refused by both validators for an index past the cap, not by one of them", () => {
    // The hook does not clamp, so this is what would travel. Either side accepting it alone is the
    // silent shape: the parent believing the cue landed while the frame dropped it.
    const message = sentByCue(MAX_SENTENCE_CUE + 1);
    expect(ParentMessageSchema.safeParse(message).success).toBe(false);
    expect(parseCommand(message)).toBeNull();
  });
});
