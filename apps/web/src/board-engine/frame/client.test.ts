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
