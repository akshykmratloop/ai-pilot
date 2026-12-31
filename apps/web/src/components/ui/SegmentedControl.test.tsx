import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SegmentedControl, type SegmentedOption } from "./SegmentedControl";

type Size = "s" | "m" | "l";
const OPTIONS: readonly SegmentedOption<Size>[] = [
  { value: "s", label: "Small", description: "1–2" },
  { value: "m", label: "Medium" },
  { value: "l", label: "Large" },
];

function Harness({ onChange }: { onChange?: (value: Size) => void }) {
  const [value, setValue] = useState<Size>("m");
  return (
    <SegmentedControl
      label="Size"
      options={OPTIONS}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("SegmentedControl", () => {
  afterEach(cleanup);

  it("exposes radio-group semantics with a roving tab stop", () => {
    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "Size" });
    const radios = screen.getAllByRole("radio");
    expect(group).toBeInTheDocument();
    expect(radios).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "Small 1–2" })).toHaveAttribute("tabindex", "-1");
    const checked = screen.getByRole("radio", { name: "Medium" });
    expect(checked).toHaveAttribute("aria-checked", "true");
    expect(checked).toHaveAttribute("tabindex", "0");
    expect(radios.filter((r) => r.getAttribute("aria-checked") === "true")).toHaveLength(1);
  });

  it("selects on click and reports the value", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "Large" }));
    expect(onChange).toHaveBeenCalledWith("l");
    expect(screen.getByRole("radio", { name: "Large" })).toHaveAttribute("aria-checked", "true");
  });

  it("moves selection and focus with arrow keys, wrapping at both ends", () => {
    render(<Harness />);
    const medium = screen.getByRole("radio", { name: "Medium" });
    fireEvent.keyDown(medium, { key: "ArrowRight" });
    const large = screen.getByRole("radio", { name: "Large" });
    expect(large).toHaveAttribute("aria-checked", "true");
    expect(large).toHaveFocus();

    fireEvent.keyDown(large, { key: "ArrowDown" });
    const small = screen.getByRole("radio", { name: "Small 1–2" });
    expect(small).toHaveAttribute("aria-checked", "true");
    expect(small).toHaveFocus();

    fireEvent.keyDown(small, { key: "ArrowLeft" });
    expect(screen.getByRole("radio", { name: "Large" })).toHaveAttribute("aria-checked", "true");
  });

  it("jumps with Home and End and ignores unrelated keys", () => {
    render(<Harness />);
    const medium = screen.getByRole("radio", { name: "Medium" });
    fireEvent.keyDown(medium, { key: "End" });
    expect(screen.getByRole("radio", { name: "Large" })).toHaveAttribute("aria-checked", "true");
    fireEvent.keyDown(screen.getByRole("radio", { name: "Large" }), { key: "Home" });
    expect(screen.getByRole("radio", { name: "Small 1–2" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.keyDown(screen.getByRole("radio", { name: "Small 1–2" }), { key: "Enter" });
    expect(screen.getByRole("radio", { name: "Small 1–2" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
});
