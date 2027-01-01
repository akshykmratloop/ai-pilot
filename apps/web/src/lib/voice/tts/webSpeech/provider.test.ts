import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpeakOptions, SpeechBoundary } from "../../types";
import { WebSpeechTtsProvider } from "./provider";

/**
 * The first test of the real provider. There was none.
 *
 * The shared contract suite's comment says "Run contract against all implementations" and it runs
 * Fake and Silent — so the only provider a student ever hears had no test of its own, and only
 * `chunking` and `voiceSelection` were covered. That is how the chunk-offset bug below could have
 * shipped: with one sentence per utterance, chunking almost never fires.
 *
 * `chunking.test.ts` has a fake synthesiser, but it records `utterance.text` and discards the
 * utterance, and its stub utterance has no `onboundary` — so there is nothing to fire a boundary
 * on. This one keeps the objects.
 */

class FakeUtterance {
  rate = 1;
  lang = "";
  voice: SpeechSynthesisVoice | null = null;
  onstart: ((event: SpeechSynthesisEvent) => void) | null = null;
  onend: ((event: SpeechSynthesisEvent) => void) | null = null;
  onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
  onboundary: ((event: SpeechSynthesisEvent) => void) | null = null;
  constructor(readonly text: string) {}
}

class FakeSynthesis {
  spoken: FakeUtterance[] = [];
  cancelled = 0;

  speak(utterance: FakeUtterance): void {
    this.spoken.push(utterance);
  }
  cancel(): void {
    this.cancelled += 1;
  }
  getVoices(): SpeechSynthesisVoice[] {
    return [
      { name: "Test", lang: "en-US", voiceURI: "urn:test", default: true } as SpeechSynthesisVoice,
    ];
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

let synth: FakeSynthesis;

beforeEach(() => {
  synth = new FakeSynthesis();
  vi.stubGlobal("speechSynthesis", synth);
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Voice selection is async even when the list is ready, so the utterances are enqueued a tick or
 * two after `speak()` returns. Waiting on the queue rather than on a fixed number of microtasks.
 */
async function speakAndWait(text: string, options?: SpeakOptions): Promise<void> {
  new WebSpeechTtsProvider().speak(text, options);
  await vi.waitFor(() => expect(synth.spoken.length).toBeGreaterThan(0));
}

const boundary = (charIndex: number, name: string) =>
  ({ charIndex, name }) as unknown as SpeechSynthesisEvent;

describe("WebSpeechTtsProvider boundaries", () => {
  it("reports the word position the engine gives it", async () => {
    const seen: SpeechBoundary[] = [];
    await speakAndWait("hello there", { onBoundary: (at) => seen.push(at) });

    synth.spoken[0]?.onboundary?.(boundary(6, "word"));
    expect(seen).toEqual([{ charIndex: 6, kind: "word" }]);
  });

  it("calls anything that is not a word a sentence", async () => {
    const seen: SpeechBoundary[] = [];
    await speakAndWait("hello", { onBoundary: (at) => seen.push(at) });

    synth.spoken[0]?.onboundary?.(boundary(0, "sentence"));
    expect(seen[0]?.kind).toBe("sentence");
  });

  /**
   * The bug this file exists for. A `boundary` event's `charIndex` is relative to ITS OWN
   * utterance, and a sentence over 180 characters is cut into several — so without the offset
   * every boundary after the first chunk points at the wrong word, and a long sentence's caption
   * would highlight from the start again halfway through.
   */
  it("offsets a boundary by where its chunk starts", async () => {
    const text = `${"alpha ".repeat(40)}end. Second sentence here.`;
    const seen: SpeechBoundary[] = [];
    await speakAndWait(text, { onBoundary: (at) => seen.push(at) });
    await vi.waitFor(() => expect(synth.spoken.length).toBeGreaterThan(1));

    const second = synth.spoken[1];
    second?.onboundary?.(boundary(7, "word"));
    expect(seen[0]?.charIndex).toBe(text.indexOf(second?.text ?? "") + 7);
    expect(seen[0]?.charIndex).toBeGreaterThan(7);
  });

  it("wires no boundary handler when nobody asked for one", async () => {
    await speakAndWait("hello");
    expect(synth.spoken[0]?.onboundary).toBeNull();
  });
});

describe("WebSpeechTtsProvider voice identity and preparation", () => {
  it("names the voice it chose", async () => {
    const onStart = vi.fn();
    await speakAndWait("hello", { onStart });

    synth.spoken[0]?.onstart?.(new Event("start") as SpeechSynthesisEvent);
    expect(onStart).toHaveBeenCalledWith({ voiceURI: "urn:test" });
  });

  it("speaks a prepared string without transforming it again", async () => {
    // Already spoken form. Running `speechText` over it again is not a no-op, because
    // `cleanForSpeech`'s line-marker strip is not idempotent.
    await speakAndWait("- - hello", { prepared: true });
    expect(synth.spoken[0]?.text).toBe("- - hello");
  });

  it("transforms an unprepared string, which is every other caller", async () => {
    await speakAndWait("- - hello", {});
    expect(synth.spoken[0]?.text).toBe("- hello");
  });
});

describe("WebSpeechTtsProvider cancellation", () => {
  /**
   * Voice selection is async, so a cancel can land between `speak()` and the `.then()` that
   * enqueues the utterances — in which case `synth.cancel()` ran against an empty queue and the
   * speech began afterwards. Pre-existing, and the narration sequencer opens this window once per
   * sentence instead of once per step.
   */
  it("does not start speaking after it has been cancelled", async () => {
    const handle = new WebSpeechTtsProvider().speak("hello there");
    handle.cancel();

    await expect(handle.finished).resolves.toBeUndefined();
    expect(synth.spoken).toHaveLength(0);
  });

  it("still speaks when it was not cancelled", async () => {
    await speakAndWait("hello there");
    expect(synth.spoken).toHaveLength(1);
  });
});

describe("WebSpeechTtsProvider priming", () => {
  it("speaks an empty utterance so the first real one is not swallowed", () => {
    new WebSpeechTtsProvider().prime();
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]?.text).toBe("");
  });

  it("does nothing at all when there is no synthesiser", () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("window", {});
    expect(() => new WebSpeechTtsProvider().prime()).not.toThrow();
  });
});
