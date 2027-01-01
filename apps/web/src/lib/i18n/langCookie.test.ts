import { LANGUAGES, LANG_CODES } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { LANG_COOKIE, LANG_INIT_SCRIPT, resolveLang } from "./langCookie";

describe("resolveLang", () => {
  /**
   * §2.4's precedence, asserted rather than described: the URL beats the cookie so a shared link
   * opens in the language it was shared in, even on a device whose owner picked the other one.
   */
  it("prefers the URL over the cookie over English", () => {
    expect(resolveLang("hi", "en")).toBe("hi");
    expect(resolveLang(undefined, "hi")).toBe("hi");
    expect(resolveLang(undefined, undefined)).toBe("en");
    expect(resolveLang("en", "hi")).toBe("en");
  });

  /**
   * Both inputs are attacker controlled and the result reaches `<html lang>`, so anything not in
   * the registry has to fall through rather than pass.
   */
  it.each([
    ["a language that does not exist", "xx"],
    ["a script tag", "<script>alert(1)</script>"],
    ["an empty string", ""],
    ["a quote that would break out of an attribute", 'en" onload="x'],
  ])("rejects %s", (_name, value) => {
    expect(resolveLang(value, undefined)).toBe("en");
    expect(resolveLang(undefined, value)).toBe("en");
  });

  it("accepts every code the registry declares", () => {
    for (const code of LANG_CODES) {
      expect(resolveLang(code, undefined)).toBe(code);
    }
  });
});

describe("LANG_INIT_SCRIPT", () => {
  /**
   * The script runs in `<head>` before hydration, so it cannot import anything — its allow-list is
   * baked in. These assert the bake is from the registry, not hand-written, because a drift would
   * show up as a language that the picker offers and the `<html>` attribute refuses.
   */
  it("carries every language's attributes", () => {
    for (const code of LANG_CODES) {
      expect(LANG_INIT_SCRIPT).toContain(`"${code}":`);
      expect(LANG_INIT_SCRIPT).toContain(`"${LANGUAGES[code].htmlLang}"`);
    }
    expect(LANG_INIT_SCRIPT).toContain(LANG_COOKIE);
  });

  /**
   * The whole point of the inline-script approach over a root-layout cookie read: it sets
   * ATTRIBUTES, never text. Text under a `lang` its copy does not match is the failure this split
   * was designed to avoid, and it is avoided by shipping the strings first (commit 4c).
   */
  it("sets attributes and never writes text", () => {
    expect(LANG_INIT_SCRIPT).toContain('setAttribute("lang"');
    expect(LANG_INIT_SCRIPT).toContain('setAttribute("dir"');
    expect(LANG_INIT_SCRIPT).not.toContain("innerHTML");
    expect(LANG_INIT_SCRIPT).not.toContain("textContent");
    expect(LANG_INIT_SCRIPT).not.toContain("document.write");
  });

  it("cannot throw into the page", () => {
    expect(LANG_INIT_SCRIPT).toContain("try{");
    expect(LANG_INIT_SCRIPT).toContain("catch(e){}");
  });

  /** Running it is the only way to know the string is valid JavaScript and does what it claims. */
  it("applies a cookie language to a fake document", () => {
    const element = { attributes: {} as Record<string, string> };
    const documentStub = {
      cookie: `theme=dark; ${LANG_COOKIE}=hi`,
      documentElement: {
        setAttribute(name: string, value: string) {
          element.attributes[name] = value;
        },
      },
    };
    const run = new Function("document", "location", "URLSearchParams", LANG_INIT_SCRIPT);
    run(documentStub, { search: "" }, URLSearchParams);
    expect(element.attributes.lang).toBe(LANGUAGES.hi.htmlLang);
    expect(element.attributes.dir).toBe("ltr");
  });

  it("lets the URL override the cookie, and ignores an unknown one", () => {
    const seen: Record<string, string> = {};
    const documentStub = {
      cookie: `${LANG_COOKIE}=hi`,
      documentElement: {
        setAttribute(name: string, value: string) {
          seen[name] = value;
        },
      },
    };
    const run = new Function("document", "location", "URLSearchParams", LANG_INIT_SCRIPT);
    run(documentStub, { search: "?lang=en" }, URLSearchParams);
    expect(seen.lang).toBe(LANGUAGES.en.htmlLang);

    const ignored: Record<string, string> = {};
    run(
      {
        cookie: "",
        documentElement: {
          setAttribute(name: string, value: string) {
            ignored[name] = value;
          },
        },
      },
      { search: "?lang=xx" },
      URLSearchParams,
    );
    expect(ignored).toEqual({});
  });
});
