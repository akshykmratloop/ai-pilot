import axe from "axe-core";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";
import { TopicLauncher } from "@/components/launcher";

/**
 * The accessibility baseline for the screens that exist today.
 *
 * `color-contrast` is DISABLED here on purpose, and it is the one rule people will look for. jsdom
 * performs no layout and `vitest.config.ts` does no CSS processing, so `globals.css` is never loaded
 * and every element resolves to no colour at all. axe cannot evaluate contrast without computed
 * styles — it reports the rule *incomplete*, not *pass* — so leaving it on would publish a green
 * baseline that is structurally blind to contrast. Contrast is instead asserted as arithmetic over
 * the token values in `tokens.contrast.test.ts`, and with the rule ENABLED in a real browser by
 * `apps/web/e2e/a11y.spec.ts` — which is where a wrong `color-mix`, an unintended opacity or a
 * specificity accident is caught, since none of those change a token hex.
 *
 * Everything axe CAN judge in jsdom — roles, names, labels, landmarks, heading order, aria-* — runs.
 *
 * Running this prints one jsdom "HTMLCanvasElement's getContext() is not implemented" line. That is
 * axe reaching for a canvas it cannot have, and it is the same missing-layout limitation described
 * above rather than a failure. Left unsilenced: it is honest evidence that colour work in this
 * environment is not measurable.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(cleanup);

const AXE_OPTIONS: axe.RunOptions = {
  rules: { "color-contrast": { enabled: false } },
  resultTypes: ["violations"],
};

async function violationsIn(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, AXE_OPTIONS);
  return results.violations.map(
    (violation) => `${violation.id} (${violation.impact}): ${violation.help}`,
  );
}

describe("accessibility baseline", () => {
  it("the launcher has no violations", async () => {
    const { container } = render(<TopicLauncher />);
    expect(await violationsIn(container)).toEqual([]);
  });

  it("the not-found page has no violations", async () => {
    const { container } = render(<NotFound />);
    expect(await violationsIn(container)).toEqual([]);
  });

  it("the error page has no violations", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { container } = render(
      <ErrorPage error={Object.assign(new Error("boom"), { digest: "abc" })} reset={vi.fn()} />,
    );
    expect(await violationsIn(container)).toEqual([]);
    consoleError.mockRestore();
  });

  /**
   * Guards the disable itself: if a future axe version renames the rule, or someone removes it from
   * the options, this fails rather than letting a blind "pass" through unnoticed.
   */
  it("disables exactly one rule, and that rule is a real axe rule", () => {
    const disabled = Object.entries(AXE_OPTIONS.rules ?? {})
      .filter(([, config]) => config.enabled === false)
      .map(([id]) => id);

    expect(disabled).toEqual(["color-contrast"]);
    expect(axe.getRules().map((rule) => rule.ruleId)).toContain("color-contrast");
  });
});
