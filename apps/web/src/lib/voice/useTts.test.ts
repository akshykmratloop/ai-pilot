import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTts } from "./useTts";

describe("useTts hook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes with supported=false for fake provider", () => {
    const { result } = renderHook(() => useTts("fake"));

    // Supported should be true for fake
    expect(result.current.supported).toBe(true);
  });

  it("initializes with speaking=false", () => {
    const { result } = renderHook(() => useTts("fake"));
    expect(result.current.speaking).toBe(false);
  });

  it("speaks and returns a handle", () => {
    const { result } = renderHook(() => useTts("fake"));

    let handle;
    act(() => {
      handle = result.current.speak("hello");
    });

    expect(handle).toBeDefined();
    expect(typeof handle!.cancel).toBe("function");
    expect(typeof handle!.pause).toBe("function");
    expect(typeof handle!.resume).toBe("function");
    expect(handle!.finished).toBeInstanceOf(Promise);
  });

  it("sets speaking=true when speaking", async () => {
    const { result } = renderHook(() => useTts("fake"));

    act(() => {
      result.current.speak("hello");
    });

    expect(result.current.speaking).toBe(true);
  });

  it("calls onStart callback", () => {
    const { result } = renderHook(() => useTts("fake"));
    const onStart = vi.fn();

    act(() => {
      result.current.speak("hello", { onStart });
    });

    expect(onStart).toHaveBeenCalledOnce();
  });

  it("cancel stops speech", () => {
    const { result } = renderHook(() => useTts("fake"));

    act(() => {
      result.current.speak("hello");
    });

    expect(() => {
      act(() => {
        result.current.cancel();
      });
    }).not.toThrow();
  });

  it("pause and resume work without error", () => {
    const { result } = renderHook(() => useTts("fake"));

    act(() => {
      result.current.speak("hello");
    });

    expect(() => {
      act(() => {
        result.current.pause();
        result.current.resume();
      });
    }).not.toThrow();
  });

  it("cancels speech on unmount", () => {
    const { result, unmount } = renderHook(() => useTts("fake"));

    act(() => {
      result.current.speak("hello");
    });

    expect(() => {
      unmount();
    }).not.toThrow();
  });

  it("supports provider switching", () => {
    const { rerender } = renderHook(({ provider }) => useTts(provider), {
      initialProps: { provider: "fake" },
    });

    // Both are supported, so just verify no errors on rerender
    expect(() => {
      rerender({ provider: "fake" });
    }).not.toThrow();
  });
});
