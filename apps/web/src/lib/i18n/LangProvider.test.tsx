import { CATALOG } from "@aipilot/protocol";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ControlBar } from "@/components/classroom/ControlBar";
import { FinishedBanner } from "@/components/classroom/ClassroomStates";
import { TrustLine } from "@/components/launcher/TrustLine";
import { LangProvider } from "./LangProvider";

/**
 * The chrome follows the provider.
 *
 * Every other test in this suite renders without a provider and asserts English, which is exactly
 * what the context default gives them — so none of them could tell a wired string from a
 * hardcoded one. These render the same components under Hindi, which only passes if the string
 * came from the catalog.
 */

afterEach(cleanup);

const DEVANAGARI = /[ऀ-ॿ]/;

const CONTROL_PROPS = {
  phase: "teaching" as const,
  isPlaying: false,
  canPrevious: true,
  canNext: true,
  isMuted: false,
  isListening: false,
  canListen: true,
  canSpeak: true,
  disabled: false,
  onPrevious: vi.fn(),
  onNext: vi.fn(),
  onTogglePlay: vi.fn(),
  onToggleMute: vi.fn(),
  onRaiseHand: vi.fn(),
  onExplainDeeper: vi.fn(),
};

describe("under a Hindi provider", () => {
  const hi = CATALOG.hi.classroom;

  it("labels the lesson controls in Hindi", () => {
    render(
      <LangProvider lang="hi">
        <ControlBar {...CONTROL_PROPS} />
      </LangProvider>,
    );
    expect(screen.getByRole("toolbar", { name: hi.controlsLabel })).toBeInTheDocument();
    expect(screen.getByLabelText(hi.previousStep)).toBeInTheDocument();
    expect(screen.getByLabelText(hi.nextStep)).toBeInTheDocument();
    expect(screen.getByText(hi.play)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: hi.explainDeeper })).toBeInTheDocument();
    // The phase chip is derived from an enum, so it is the one most likely to stay hardcoded.
    expect(screen.getByText(hi.phaseTeaching)).toBeInTheDocument();
  });

  it("writes the finished banner in Hindi", () => {
    render(
      <LangProvider lang="hi">
        <FinishedBanner onReplay={vi.fn()} />
      </LangProvider>,
    );
    expect(screen.getByRole("heading", { name: hi.finishedTitle })).toBeInTheDocument();
    expect(screen.getByText(hi.finishedText)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: hi.replay })).toBeInTheDocument();
  });

  it("writes the launcher's trust line in Hindi", () => {
    render(
      <LangProvider lang="hi">
        <TrustLine />
      </LangProvider>,
    );
    expect(screen.getByText(CATALOG.hi.launcher.trustLead)).toBeInTheDocument();
    expect(screen.getByText(CATALOG.hi.launcher.trustText)).toBeInTheDocument();
  });
});

describe("without a provider", () => {
  /**
   * The default is `en`, not a throw, because `app/error.tsx` and `app/not-found.tsx` render
   * above `RoomShell` and a 404 that crashed for want of a language would be worse than a 404 in
   * English. Asserted so the default stays deliberate.
   */
  it("falls back to English rather than failing", () => {
    render(<ControlBar {...CONTROL_PROPS} />);
    const label = CATALOG.en.classroom.previousStep;
    expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(label).not.toMatch(DEVANAGARI);
  });
});
