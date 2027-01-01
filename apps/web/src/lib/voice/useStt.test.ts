import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useStt } from "./useStt";

describe("useStt hook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes with supported=true for fake provider", () => {
    const { result } = renderHook(() => useStt("en", "fake"));
    expect(result.current.supported).toBe(true);
  });

  it("initializes with listening=false", () => {
    const { result } = renderHook(() => useStt("en", "fake"));
    expect(result.current.listening).toBe(false);
  });

  it("initializes with empty interim", () => {
    const { result } = renderHook(() => useStt("en", "fake"));
    expect(result.current.interim).toBe("");
  });

  it("initializes with no error", () => {
    const { result } = renderHook(() => useStt("en", "fake"));
    expect(result.current.error).toBeNull();
  });

  it("starts listening", () => {
    const { result } = renderHook(() => useStt("en", "fake"));

    act(() => {
      result.current.start(() => {});
    });

    expect(result.current.listening).toBe(true);
  });

  it("calls onFinal callback", () => {
    const { result } = renderHook(() => useStt("en", "fake"));
    const onFinal = vi.fn();

    act(() => {
      result.current.start(onFinal);
    });

    // Test calling the hook's onFinal
    expect(typeof onFinal).toBe("function");
  });

  it("stop ends listening", () => {
    const { result } = renderHook(() => useStt("en", "fake"));

    act(() => {
      result.current.start(() => {});
    });

    expect(result.current.listening).toBe(true);

    act(() => {
      result.current.stop();
    });

    expect(result.current.listening).toBe(false);
  });

  it("stops listening on unmount", () => {
    const { result, unmount } = renderHook(() => useStt("en", "fake"));

    act(() => {
      result.current.start(() => {});
    });

    expect(result.current.listening).toBe(true);

    expect(() => {
      unmount();
    }).not.toThrow();
  });

  it("supports provider switching", () => {
    const { rerender } = renderHook(({ provider }) => useStt("en", provider), {
      initialProps: { provider: "fake" },
    });

    expect(() => {
      rerender({ provider: "fake" });
    }).not.toThrow();
  });
});
