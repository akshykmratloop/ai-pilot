import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STYLE_CATALOG, STYLE_IDS } from "@aipilot/protocol";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { STYLE_THUMBS } from "./index";

afterEach(cleanup);

const dir = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((file) => file.endsWith(".tsx") && !file.includes(".test."));

/**
 * The contact sheet is how the owner checks that the 35 styles actually look different (E1, I5).
 * These tests check the things that can be checked without eyes: that all 35 exist, that none is
 * a copy of another, and that none of them hardcodes a colour.
 */

describe("the 35 thumbnails", () => {
  /** A missing file and an extra one both fail, which is what keeps 35 at 35. */
  it("has exactly one per catalog id", () => {
    expect(Object.keys(STYLE_THUMBS).sort()).toEqual([...STYLE_IDS].sort());
    expect(files.map((file) => file.replace(/\.tsx$/, "")).sort()).toEqual([...STYLE_IDS].sort());
  });

  /**
   * The point of the sheet. Two identical drawings would pass every other test here while making
   * the sheet useless for the one job it has.
   */
  it("draws something different in every one", () => {
    const bodies = files.map((file) => {
      const source = readFileSync(join(dir, file), "utf8");
      const start = source.indexOf("<svg");
      return source.slice(start, source.indexOf("</svg>"));
    });
    expect(new Set(bodies).size).toBe(35);
  });

  /**
   * The drift test forbids colour literals anywhere under `src`, and these are 35 files full of
   * fills. Asserted here as well so the failure names the thumbnail rather than the repo.
   */
  it("takes every colour from a board token", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const source = readFileSync(join(dir, file), "utf8");
      if (/#[0-9a-f]{3,8}\b/i.test(source) || /\b(rgba?|hsla?)\(/i.test(source)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("names the drawing for a screen reader", () => {
    render(
      <>
        {STYLE_IDS.map((id) => {
          const Thumb = STYLE_THUMBS[id];
          return <Thumb key={id} title={STYLE_CATALOG[id].label.en} />;
        })}
      </>,
    );
    expect(screen.getAllByRole("img")).toHaveLength(35);
    expect(screen.getByRole("img", { name: STYLE_CATALOG.venn.label.en })).toBeInTheDocument();
  });

  /** 96x60 everywhere, so the sheet is a grid rather than a ragged column. */
  it("uses one frame for all of them", () => {
    for (const file of files) {
      expect(readFileSync(join(dir, file), "utf8")).toContain('viewBox="0 0 96 60"');
    }
  });
});
