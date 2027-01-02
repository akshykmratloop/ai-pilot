import { describe, expect, it } from "vitest";
import { AttributeNotAllowedError, createSvg, setAttr, setText, setVar, units } from "./dom";

function rect() {
  return createSvg(document, "rect");
}

describe("createSvg", () => {
  it("creates in the SVG namespace, so the element actually renders as SVG", () => {
    expect(rect().namespaceURI).toBe("http://www.w3.org/2000/svg");
  });
});

describe("setText", () => {
  it("sets text rather than markup", () => {
    const element = createSvg(document, "text");
    setText(element, "सूरज की रोशनी");
    expect(element.textContent).toBe("सूरज की रोशनी");
  });

  /**
   * The case this module exists for. `cleanText` deliberately keeps `<` and `>` as ordinary text
   * (`.claude/rules/validation.md`), so a label CAN contain a literal tag — it must stay inert.
   */
  it("keeps a literal script tag inert, with no element created", () => {
    const element = createSvg(document, "text");
    setText(element, "<script>alert(1)</script>");
    expect(element.textContent).toBe("<script>alert(1)</script>");
    expect(element.querySelector("script")).toBeNull();
    expect(element.children).toHaveLength(0);
  });

  it("keeps an inequality a child would legitimately write", () => {
    const element = createSvg(document, "text");
    setText(element, "5 < 10 और 20 > 15");
    expect(element.textContent).toBe("5 < 10 और 20 > 15");
  });
});

describe("setAttr", () => {
  it.each(["x", "y", "width", "height", "fill", "stroke-width", "viewBox", "text-anchor"])(
    "writes the whitelisted %s",
    (name) => {
      const element = rect();
      setAttr(element, name, "1");
      expect(element.getAttribute(name)).toBe("1");
    },
  );

  it("accepts a number and writes it as a string", () => {
    const element = rect();
    setAttr(element, "x", 12.5);
    expect(element.getAttribute("x")).toBe("12.5");
  });

  /**
   * Throwing rather than no-opping is the point: a silent skip would ship a shape with no geometry,
   * which looks like a blank board and reports nothing — the K3 failure mode.
   */
  it.each(["onclick", "onload", "href", "xlink:href", "style", "id", "srcdoc", "formaction"])(
    "throws on %s instead of writing it",
    (name) => {
      const element = rect();
      expect(() => setAttr(element, name, "x")).toThrow(AttributeNotAllowedError);
      expect(element.getAttribute(name)).toBeNull();
    },
  );

  it("is case-sensitive, so a cased variant cannot slip past the list", () => {
    expect(() => setAttr(rect(), "ONCLICK", "x")).toThrow(AttributeNotAllowedError);
    expect(() => setAttr(rect(), "Fill", "x")).toThrow(AttributeNotAllowedError);
  });

  /** `marker-end` was whitelisted in an earlier draft; D9 draws arrowheads as a polygon instead. */
  it("does not allow marker-end, since a marker needs id and refX as well", () => {
    expect(() => setAttr(rect(), "marker-end", "url(#a)")).toThrow(AttributeNotAllowedError);
  });
});

describe("setVar", () => {
  it("sets a custom property", () => {
    const element = rect();
    setVar(element, "--stroke-w", "0.5px");
    expect(element.style.getPropertyValue("--stroke-w")).toBe("0.5px");
  });

  it("throws on a name that is not a custom property", () => {
    expect(() => setVar(rect(), "font-size", "2px")).toThrow(AttributeNotAllowedError);
    expect(() => setVar(rect(), "-stroke", "2px")).toThrow(AttributeNotAllowedError);
  });

  /** The route exists so the `style` ATTRIBUTE can stay off the whitelist; prove it still is. */
  it("does not open a path to the style attribute", () => {
    expect(() => setAttr(rect(), "style", "x")).toThrow(AttributeNotAllowedError);
  });
});

describe("units", () => {
  /**
   * A bare number through `var()` into `font-size` is invalid CSS and inherits 16 px instead —
   * a failure jsdom cannot see, since it computes no styles. Inside a viewBox, px IS the user unit.
   */
  it("suffixes px, because a unitless length is invalid in CSS", () => {
    expect(units(2)).toBe("2px");
    expect(units(0.5)).toBe("0.5px");
  });
});
