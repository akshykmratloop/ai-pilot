import { describe, expect, it } from "vitest";
import { connect } from "./client";
import { harness, renderCommand, EMBEDDER, EMBEDDER_ORIGIN, VISUAL_ID } from "./client.testkit";

/** The handshake and the render path. The audit half is in `client.audit.test.ts`. */

describe("the handshake", () => {
  it("announces ready once the port arrives", async () => {
    const frame = harness();
    await frame.open();
    expect(frame.received).toEqual([{ type: "ready" }]);
  });

  it("records a boot id that a reload would change", async () => {
    // What criterion 1 actually compares. A Playwright locator re-resolves after a remount and
    // would still find an iframe; this value comes from the document's own timeline origin.
    const frame = harness();
    await frame.open();
    expect(frame.win.__bbBoot).toBe(1_700_000_000_000);
  });

  it("says nothing until the handshake actually arrives", async () => {
    const frame = harness();
    connect(frame.win);
    expect(frame.received).toEqual([]);
  });

  it("refuses a port from anyone but the embedder", async () => {
    /*
     * Half the inbound trust boundary, asserted; the origin is the other half, below.
     *
     * Without this the frame would take a `MessagePort` from any window able to reach it and then
     * trust everything arriving on it, because the handshake is the only place a sender is ever
     * examined — after it, every message travels on the port.
     */
    const frame = harness();
    connect(frame.win, EMBEDDER_ORIGIN);
    const channel = new MessageChannel();
    frame.postFrom({ name: "not-the-parent" }, { type: "connect" }, channel.port2);
    expect(frame.received).toEqual([]);
  });

  it("refuses a port that did not come from the origin it was embedded from", async () => {
    // The second half of the same boundary: the right window, the wrong server. Identity alone
    // does not say the embedder is who this document was built to expect.
    const frame = harness();
    connect(frame.win, EMBEDDER_ORIGIN);
    const channel = new MessageChannel();
    frame.postFrom(EMBEDDER, { type: "connect" }, channel.port2, "https://evil.test");
    expect(frame.received).toEqual([]);
  });
});

describe("rendering a scene", () => {
  it("draws it into the body and reports rendered for that visualId", async () => {
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand());

    expect(frame.doc.querySelectorAll("svg")).toHaveLength(1);
    expect(frame.doc.querySelectorAll("svg > g > *").length).toBeGreaterThan(0);
    expect(frame.received.at(-1)).toMatchObject({ type: "rendered", visualId: VISUAL_ID });
  });

  it("replaces the previous picture rather than stacking onto it", async () => {
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand());
    await frame.send(renderCommand({ visualId: "22222222-3333-4444-8555-666666666666" }));
    expect(frame.doc.querySelectorAll("svg")).toHaveLength(1);
  });

  it("sets the document language from htmlLang, not from the bare code", async () => {
    // A frame opened in `en` drawing a `hi` scene: C3 fails silently if the attribute stays `en`,
    // and is subtly wrong if it becomes `hi` where the registry says `hi-IN`.
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand());
    expect(frame.doc.documentElement.getAttribute("lang")).toBe("hi-IN");
    expect(frame.doc.documentElement.getAttribute("dir")).toBe("ltr");
  });

  it("drops a malformed render instead of throwing, leaving the board usable", async () => {
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ fontFloorPx: 0 }));
    expect(frame.received).toEqual([{ type: "ready" }]);

    await frame.send(renderCommand());
    expect(frame.received.at(-1)).toMatchObject({ type: "rendered" });
  });

  it("converts the floor through the letterboxed scale, not the width alone", async () => {
    // A tall frame renders at the height's scale, so the floor in units must be LARGER there. Using
    // the width would put text under R4 on exactly the shape with the most room.
    const wide = harness({ width: 1600, height: 1000 });
    const tall = harness({ width: 1600, height: 500 });
    await wide.open();
    await tall.open();
    await wide.send(renderCommand());
    await tall.send(renderCommand());

    // Read from `--label-size` on the root, not from a `text` element: slice 2's D4 gives the floor
    // exactly one owner, so a label with no size of its own carries `font-size: var(--label-size)`
    // and the number lives on the root (`render.ts:90`).
    const floorOf = (doc: Document): number =>
      Number.parseFloat(
        (doc.querySelector("svg") as SVGSVGElement | null)?.style.getPropertyValue(
          "--label-size",
        ) ?? "0",
      );
    expect(floorOf(wide.doc)).toBeGreaterThan(0);
    expect(floorOf(tall.doc)).toBeGreaterThan(floorOf(wide.doc));
  });
});

describe("pause, resume and reduced motion", () => {
  it("toggles the paused class the base style defines", async () => {
    const frame = harness();
    await frame.open();
    await frame.send({ type: "pause" });
    expect(frame.doc.documentElement.classList.contains("bb-paused")).toBe(true);
    await frame.send({ type: "resume" });
    expect(frame.doc.documentElement.classList.contains("bb-paused")).toBe(false);
  });

  it("records the reduced-motion flag for slice 2b's tween core to read", async () => {
    const frame = harness();
    await frame.open();
    await frame.send({ type: "reduced_motion", on: true });
    expect(frame.doc.documentElement.dataset.reducedMotion).toBe("on");
  });
});

/** A scene with one animated verb, so there is a clock to observe at all. */
const MOVING_SCENE = `S flat_vector hi
circ a 80 50 6 "A"
fade a ~1`;

describe("the clock the frame retains", () => {
  it("starts one for a scene with a verb, and for a verbless one too, because nodes enter", async () => {
    // The verbless case is not a still board: §3.1 gives every preset a default enter verb, so the
    // testkit's two nodes arrive with `flat_vector`'s `fade`. A board that asked for no frame here
    // would be a board whose nodes never appeared.
    const still = harness();
    await still.open();
    await still.send(renderCommand());
    expect(still.isRunning()).toBe(true);

    const moving = harness();
    await moving.open();
    await moving.send(renderCommand({ scene: MOVING_SCENE }));
    expect(moving.isRunning()).toBe(true);
  });

  it("asks for no frame when every node has a verb this slice cannot animate", async () => {
    const deferred = `S flat_vector hi
circ a 80 50 6 "A"
count a 0 10`;
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ scene: deferred }));
    // `count` is deferred to slice 2d, and writing it suppresses `a`'s enter, so nothing moves.
    expect(frame.isRunning()).toBe(false);
  });

  it("stops the previous clock before the next render clears the board", async () => {
    /*
     * One frame pending, not two.
     *
     * `clearBoard` destroys the `<svg>` the running clock writes to, so a survivor would tick
     * against a detached tree for the rest of the class. Two pending frames is what that looks
     * like from here, and it is the only way the leak is visible without a real browser.
     */
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ scene: MOVING_SCENE }));
    await frame.send(
      renderCommand({ scene: MOVING_SCENE, visualId: "22222222-3333-4444-8555-666666666666" }),
    );
    expect(await frame.frame(0)).toBe(1);
  });

  it("pauses and resumes the loop, which the CSS rule alone cannot do", async () => {
    // `animation-play-state` stops a CSS animation and has no authority over a rAF loop, so the
    // class and the clock are both switched or the board keeps moving through a pause.
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ scene: MOVING_SCENE }));
    await frame.send({ type: "pause" });
    expect(frame.isRunning()).toBe(false);
    await frame.send({ type: "resume" });
    expect(frame.isRunning()).toBe(true);
  });

  it("starts paused when the board was already paused at render time", async () => {
    // `StageFrame.tsx` renders while paused, so this is a sequence the classroom actually produces.
    const frame = harness();
    await frame.open();
    await frame.send({ type: "pause" });
    await frame.send(renderCommand({ scene: MOVING_SCENE }));
    expect(frame.isRunning()).toBe(false);
  });

  it("settles the board when reduced motion arrives mid-render", async () => {
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ scene: MOVING_SCENE }));
    await frame.frame(0);
    await frame.send({ type: "reduced_motion", on: true });
    await frame.frame(16);
    expect(frame.doc.querySelector("svg ellipse")?.getAttribute("opacity")).toBe("1");
  });

  it("runs a cued verb only once the host says that sentence has begun", async () => {
    const cued = `S flat_vector hi
circ a 80 50 6 "A"
@s1
fade a ~1`;
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ scene: cued }));
    await frame.frame(0);
    expect(frame.doc.querySelector("svg ellipse")?.getAttribute("opacity")).toBeNull();

    await frame.send({ type: "cue", index: 1 });
    await frame.frame(1_000);
    expect(frame.doc.querySelector("svg ellipse")?.getAttribute("opacity")).toBe("1");
  });

  it("drops a cue that arrives before any board is drawn, rather than throwing", async () => {
    const frame = harness();
    await frame.open();
    await frame.send({ type: "cue", index: 3 });
    expect(frame.received).toEqual([{ type: "ready" }]);
  });

  it("reports render_error for the visual when a verb throws mid-tick", async () => {
    // The gap this closes: the handler's own try/catch wraps `drawScene` only, so a throw three
    // frames later would stop the board with no message at all.
    const frame = harness();
    await frame.open();
    await frame.send(renderCommand({ scene: MOVING_SCENE }));
    const mark = frame.doc.querySelector("svg ellipse");
    expect(mark).not.toBeNull();
    if (mark !== null) {
      mark.setAttribute = () => {
        throw new Error("the host refused the write");
      };
    }
    await frame.frame(0);

    expect(frame.received.at(-1)).toMatchObject({
      type: "render_error",
      visualId: VISUAL_ID,
      line: 0,
      code: "Error",
    });
    expect(frame.isRunning()).toBe(false);
  });
});
