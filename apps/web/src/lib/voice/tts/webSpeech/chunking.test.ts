import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSpeechTtsProvider } from "./provider";

/**
 * The chunker, characterised before it changes — the other half of this commit's safety net.
 *
 * Chrome truncates an utterance at roughly 15 seconds, so long narration is cut into chunks at a
 * sentence boundary. The boundary test is `/[.!?]/`, which cannot see a danda (।), so Hindi
 * narration past the chunk length is cut at an arbitrary character — mid-word, mid-conjunct.
 * The next commit fixes that from `LanguageCore.sentenceEnd`. These tests pin today's English
 * behaviour so the fix cannot change it.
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

async function speak(text: string): Promise<string[]> {
  const provider = new WebSpeechTtsProvider();
  const handle = provider.speak(text);
  await handle.finished;
  return synth.spoken;
}

/** 180 is the provider's chunk length; these build text either side of it. */
const SENTENCE = "This is a sentence about plants that is long enough to matter. ";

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
   * The defect, pinned as current behaviour: a danda is not a boundary, so Hindi is cut wherever
   * the fallback space search lands — or at the hard limit, mid-word.
   */
  it("does not treat a danda as a sentence boundary", async () => {
    const hindi = "पौधे सूरज की रोशनी से अपना भोजन बनाते हैं। यह प्रक्रिया प्रकाश संश्लेषण कहलाती है। ";
    const spoken = await speak(hindi.repeat(4).trim());
    expect(spoken.length).toBeGreaterThan(1);
    const brokenAtDanda = spoken.slice(0, -1).filter((chunk) => chunk.endsWith("।"));
    expect(brokenAtDanda).toHaveLength(0);
  });
});
