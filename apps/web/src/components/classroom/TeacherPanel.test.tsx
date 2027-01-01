import { LANGUAGES } from "@aipilot/protocol";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LangProvider } from "@/lib/i18n";
import { TeacherPanel } from "./TeacherPanel";
import type { TeacherMood } from "./types";
import type { Caption } from "./useCaptionTrack";

afterEach(cleanup);

/**
 * One sentence being said, with no word timing — which is tier C, the honest state for a panel
 * test: whether a word is marked is `CaptionWords`' business and is tested beside it.
 */
function saying(text: string): Caption {
  return { sentences: [text], activeSentence: 0, activeWord: null, emphasis: [], tier: "C" };
}

/**
 * The caption lives in TWO nodes now, so its text is in the document twice: once in the
 * visually-hidden `role="status"` that announces it, and once in the `aria-hidden` half that
 * draws it word by word. A plain `getByText` would find both and throw, so assertions say which
 * half they mean.
 */
function announced(): HTMLElement {
  return screen.getByRole("status");
}

/**
 * The other half: the scroll region that DRAWS the caption, kept out of the accessibility tree.
 * It is the announced node's next sibling by construction — the two are written as a pair in
 * `TeacherPanel`, and a test that reached it by class name would pass while they drifted apart.
 */
function captionBox(): HTMLElement {
  const box = announced().nextElementSibling;
  if (!(box instanceof HTMLElement)) throw new Error("the caption's visible half is missing");
  return box;
}

describe("TeacherPanel", () => {
  it("renders Aria as the title", () => {
    render(
      <TeacherPanel
        mood="idle"
        caption={null}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    expect(screen.getByText("Aria")).toBeInTheDocument();
  });

  it("displays step title when provided", () => {
    render(
      <TeacherPanel
        mood="idle"
        caption={null}
        stepTitle="Gravity 101"
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    expect(screen.getByText("Gravity 101")).toBeInTheDocument();
  });

  it("sets avatar aria-label for each mood", () => {
    const moods: TeacherMood[] = ["idle", "speaking", "listening", "thinking"];
    moods.forEach((mood) => {
      const { unmount } = render(
        <TeacherPanel
          mood={mood}
          caption={null}
          stepTitle={null}
          isPlanning={false}
          voiceMissing={false}
        />,
      );
      const avatar = screen.getByRole("img", { name: `Aria, ${mood}` });
      expect(avatar).toBeInTheDocument();
      unmount();
    });
  });

  it("shows speech text in aria-live region", () => {
    render(
      <TeacherPanel
        mood="speaking"
        caption={saying("Let me explain this...")}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    const liveRegion = announced();
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(liveRegion).toHaveTextContent("Let me explain this...");
  });

  /**
   * The split itself, which is the whole point of the two nodes: the sentence is announced once as
   * an atomic live region, and the half that moves a highlight word by word is hidden. A highlight
   * inside the live region would re-announce the caption on every word.
   */
  it("announces the sentence once and hides the half that draws it", () => {
    render(
      <TeacherPanel
        mood="speaking"
        caption={saying("Water moves in a loop")}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    expect(announced()).toHaveAttribute("aria-atomic", "true");
    expect(announced()).toHaveClass("sr-only");
    expect(captionBox()).toHaveAttribute("aria-hidden", "true");
    expect(captionBox()).toHaveTextContent("Water moves in a loop");
  });

  it("shows planning message when isPlanning is true", () => {
    render(
      <TeacherPanel
        mood="thinking"
        caption={null}
        stepTitle={null}
        isPlanning={true}
        voiceMissing={false}
      />,
    );
    expect(announced()).toHaveTextContent(/aria is planning your lesson/i);
  });

  it("shows ready message when idle with no speech", () => {
    render(
      <TeacherPanel
        mood="idle"
        caption={null}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    expect(announced()).toHaveTextContent("Aria is ready");
  });

  it("prioritizes planning message over speech", () => {
    render(
      <TeacherPanel
        mood="thinking"
        caption={saying("Some speech")}
        stepTitle={null}
        isPlanning={true}
        voiceMissing={false}
      />,
    );
    expect(announced()).toHaveTextContent(/aria is planning your lesson/i);
    // Neither half, so the planning message is not merely on top of the spoken line.
    expect(announced()).not.toHaveTextContent("Some speech");
    expect(captionBox()).not.toHaveTextContent("Some speech");
  });

  it("displays speech when not planning", () => {
    render(
      <TeacherPanel
        mood="speaking"
        caption={saying("Water boils at 100°C")}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    expect(announced()).toHaveTextContent("Water boils at 100°C");
    expect(screen.queryByText(/aria is planning/i)).not.toBeInTheDocument();
  });

  it("caption region has overflow scrolling", () => {
    render(
      <TeacherPanel
        mood="idle"
        caption={null}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    // The scroll region is the VISIBLE half; the announced half is `sr-only` and never scrolls.
    const captionRegion = captionBox();
    expect(captionRegion).toHaveClass("overflow-y-auto", "overscroll-contain");
    expect(captionRegion).toHaveClass("max-h-24", "min-h-0");
  });

  /**
   * The no-voice notice. `selectVoice` returns `undefined` rather than narrating Devanagari
   * through an English voice, and this is the sentence that tells the student why it went quiet.
   */
  it("says nothing about voices when the browser has one", () => {
    render(
      <TeacherPanel
        mood="idle"
        caption={null}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
      />,
    );
    expect(screen.queryByText(/voice/i)).not.toBeInTheDocument();
  });

  it("explains the silence when the browser has no voice for the language", () => {
    render(
      <TeacherPanel mood="idle" caption={null} stepTitle={null} isPlanning={false} voiceMissing />,
    );
    const notice = screen.getByText(/written but not spoken/i);
    expect(notice).toBeInTheDocument();
    expect(notice).toHaveTextContent(LANGUAGES.en.nativeName);
    // Announced, but not as a second `status` region competing with the caption above it.
    expect(notice).toHaveAttribute("aria-live", "polite");
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("names the lesson's own language, in that language", () => {
    render(
      <LangProvider lang="hi">
        <TeacherPanel mood="idle" caption={null} stepTitle={null} isPlanning={false} voiceMissing />
      </LangProvider>,
    );
    expect(screen.getByText(new RegExp(LANGUAGES.hi.nativeName))).toBeInTheDocument();
    expect(screen.queryByText(/written but not spoken/i)).not.toBeInTheDocument();
  });

  it("renders with custom className", () => {
    render(
      <TeacherPanel
        mood="idle"
        caption={null}
        stepTitle={null}
        isPlanning={false}
        voiceMissing={false}
        className="custom-class"
      />,
    );
    expect(screen.getByText("Aria").closest(".custom-class")).toBeInTheDocument();
  });
});
