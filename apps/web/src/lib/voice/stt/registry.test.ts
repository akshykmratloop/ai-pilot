// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createStt, getDefaultStt } from "./registry";
import { VoiceError } from "../types";

describe("STT Registry", () => {
  it("creates webspeech provider by default", () => {
    const provider = createStt("webspeech");
    expect(provider.name).toBe("webspeech");
    expect(typeof provider.start).toBe("function");
  });

  it("creates fake provider", () => {
    const provider = createStt("fake");
    expect(provider.name).toBe("fake");
    expect(provider.isSupported()).toBe(true);
  });

  it("throws on unknown provider", () => {
    expect(() => createStt("unknown")).toThrow(VoiceError);
  });

  it("is case insensitive", () => {
    const provider = createStt("FAKE");
    expect(provider.name).toBe("fake");
  });

  it("gets default provider name", () => {
    const name = getDefaultStt();
    expect(typeof name).toBe("string");
    expect(name.length > 0).toBe(true);
  });
});
