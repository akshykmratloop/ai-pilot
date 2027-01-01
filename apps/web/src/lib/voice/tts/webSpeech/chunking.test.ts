import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSpeechTtsProvider } from "./provider";

/**
 * The chunker, characterised before it changes — the other half of this commit's safety net.
 *
 * Chrome truncates an utterance at roughly 15 seconds, so long narration is cut into chunks at a
 * sentence boundary. The boundary characters now come from `LanguageCore.sentenceEnd`, so Hindi
 * breaks on the danda; they used to be a hardcoded `/[.!?]/`, which could not see one at all.
 * The English assertions here are unchanged from the commit before the fix — that is what makes
 * them evidence rather than decoration.
 *
 * The chunker is private, so it is exercised through `speak()` against a fake synthesiser: what
 * matters is the text each utterance carries, which is exactly what the student hears.
 */

class FakeSynthesis {
  spoken: string[] = [];
  speak(utterance: SpeechSynthesisUtterance): void {
    this.spoken.push(utterance.text);
    // The last utterance's `onend` resolves the handle; firing it keeps the provider tidy.
    queueMicrotask(() => utterance.onend?.(new Event("end") as SpeechSynthesisEvent));
  }
  cancel(): void {}
  /** One voice, so `getVoices` resolves at once instead of waiting 5 s for `voiceschanged`. */
  getVoices(): SpeechSynthesisVoice[] {
    return [
      {
        name: "Test",
        lang: "en-US",
        voiceURI: "t",
        default: true,
        localService: true,
      } as SpeechSynthesisVoice,
    ];
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

let synth: FakeSynthesis;

beforeEach(() => {
  synth = new FakeSynthesis();
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      lang = "";
      onstart: (() => void) | null = null;
      onend: ((event: SpeechSynthesisEvent) => void) | null = null;
      onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function speak(text: string, lang: "en" | "hi" = "en"): Promise<string[]> {
  const provider = new WebSpeechTtsProvider();
  const handle = provider.speak(text, { lang });
  await handle.finished;
  return synth.spoken;
}

/** 180 is the provider's chunk length; these build text either side of it. */
const SENTENCE = "This is a sentence about plants that is long enough to matter. ";
const HINDI = "पौधे सूरज की रोशनी से अपना भोजन बनाते हैं। यह प्रक्रिया प्रकाश संश्लेषण कहलाती है। ";

describe("chunking, as it behaves today", () => {
  it("speaks short text as one utterance", async () => {
    expect(await speak("Plants make food from light.")).toEqual(["Plants make food from light."]);
  });

  it("breaks at a full stop when one is within the lookback window", async () => {
    // 36 characters, so a full stop always falls inside the 50-character backward search.
    const spoken = await speak("Plants make food from sunlight here. ".repeat(8).trim());
    expect(spoken.length).toBeGreaterThan(1);
    for (const chunk of spoken.slice(0, -1)) {
      expect(chunk.endsWith(".")).toBe(true);
    }
  });

  /**
   * The lookback is only 50 characters, so a sentence longer than that pushes the nearest full
   * stop out of range and the chunker falls through to the space search — cutting mid-sentence,
   * here between "to" and "matter.". Pinned as current behaviour because it is a real weakness of
   * the window size, and the next commit must not change it by accident while fixing the danda.
   */
  it("falls through to a space when the nearest full stop is out of range", async () => {
    const spoken = await speak(SENTENCE.repeat(4).trim());
    expect(spoken).toHaveLength(2);
    expect(spoken[0]?.endsWith("long enough to")).toBe(true);
    expect(spoken[1]?.startsWith("matter.")).toBe(true);
  });

  it("keeps every word: the chunks rejoin to the original", async () => {
    const text = SENTENCE.repeat(3).trim();
    const spoken = await speak(text);
    expect(spoken.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });

  /**
   * The fix this commit exists for. The previous commit pinned the opposite — zero chunks ending
   * on a danda — and that is what the diff of this file records.
   */
  it("breaks Hindi on the danda", async () => {
    const spoken = await speak(HINDI.repeat(4).trim(), "hi");
    expect(spoken.length).toBeGreaterThan(1);
    for (const chunk of spoken.slice(0, -1)) {
      expect(chunk.endsWith("।")).toBe(true);
    }
  });

  /**
   * And the boundary set is per language, not global: an English lesson must not start treating a
   * danda as a full stop, because `sentenceEnd` is what decides and English does not list it.
   */
  it("still ignores the danda for an English lesson", async () => {
    const spoken = await speak(HINDI.repeat(4).trim(), "en");
    expect(spoken.slice(0, -1).filter((chunk) => chunk.endsWith("।"))).toHaveLength(0);
  });

  it("keeps every Hindi word too", async () => {
    const text = HINDI.repeat(4).trim();
    const spoken = await speak(text, "hi");
    expect(spoken.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });
});
