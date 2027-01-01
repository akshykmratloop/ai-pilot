// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createTts, getDefaultTts } from "./registry";
import { VoiceError } from "../types";

describe("TTS Registry", () => {
  it("creates webspeech or silent provider", () => {
    const provider = createTts("webspeech");
    // In jsdom, speechSynthesis is unavailable, so it falls back to silent
    expect(["webspeech", "silent"]).toContain(provider.name);
    expect(typeof provider.speak).toBe("function");
  });

  it("creates silent provider", () => {
    const provider = createTts("silent");
    expect(provider.name).toBe("silent");
    expect(provider.isSupported()).toBe(true);
  });

  it("creates fake provider", () => {
    const provider = createTts("fake");
    expect(provider.name).toBe("fake");
    expect(provider.isSupported()).toBe(true);
  });

  it("throws on unknown provider", () => {
    expect(() => createTts("unknown")).toThrow(VoiceError);
  });

  it("is case insensitive", () => {
    const provider = createTts("SILENT");
    expect(provider.name).toBe("silent");
  });

  it("gets default provider name", () => {
    const name = getDefaultTts();
    expect(typeof name).toBe("string");
    expect(name.length > 0).toBe(true);
  });
});
