import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpeedControl } from "./SpeedControl";

afterEach(cleanup);

/**
 * The header's speaking-speed control (requirement D4).
 *
 * The stepping itself belongs to the protocol's `slower`/`faster`, and what a press does to the
 * voice belongs to `usePlayer.speed.test.ts`. What is asserted here is the part a child meets: a
 * press cannot take them past an end, and a screen reader hears which speed they are on.
 */

function control(speed: 0.7 | 0.85 | 1.0 | 1.25) {
  const onSlower = vi.fn();
  const onFaster = vi.fn();
  render(<SpeedControl speed={speed} onSlower={onSlower} onFaster={onFaster} />);
  return { onSlower, onFaster };
}

describe("SpeedControl", () => {
  it("shows the factor it is on", () => {
    control(0.85);
    expect(screen.getByRole("group", { name: /speaking speed 0\.85×/i })).toBeInTheDocument();
  });

  it("steps in both directions", () => {
    const { onSlower, onFaster } = control(1.0);
    fireEvent.click(screen.getByRole("button", { name: /slower/i }));
    fireEvent.click(screen.getByRole("button", { name: /faster/i }));
    expect(onSlower).toHaveBeenCalledTimes(1);
    expect(onFaster).toHaveBeenCalledTimes(1);
  });

  /** A child who keeps pressing must not wrap round to the speed they were escaping. */
  it("cannot be pressed past the floor", () => {
    const { onSlower } = control(0.7);
    const button = screen.getByRole("button", { name: /slower/i });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onSlower).not.toHaveBeenCalled();
  });

  it("cannot be pressed past the ceiling", () => {
    const { onFaster } = control(1.25);
    expect(screen.getByRole("button", { name: /faster/i })).toBeDisabled();
    expect(onFaster).not.toHaveBeenCalled();
  });

  /**
   * The factor is announced by the group's own label, so the printed copy of it is decoration. A
   * reader that met both would hear "speaking speed 1× 1×".
   */
  it("hides the printed factor from the accessibility tree", () => {
    control(1.0);
    expect(screen.getByText("1×")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("group", { name: /speaking speed 1×/i })).toBeInTheDocument();
  });
});
