import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { IconButton } from "./IconButton";
import { TextField } from "./TextField";

afterEach(cleanup);

describe("Button", () => {
  it("defaults to type=button and blocks clicks while loading", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("IconButton", () => {
  it("always has an accessible name", () => {
    render(
      <IconButton label="Close">
        <svg />
      </IconButton>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});

describe("Chip", () => {
  it("exposes aria-pressed only when it is a toggle", () => {
    render(
      <>
        <Chip>Plain</Chip>
        <Chip selected>Picked</Chip>
      </>,
    );
    expect(screen.getByRole("button", { name: "Plain" })).not.toHaveAttribute("aria-pressed");
    expect(screen.getByRole("button", { name: "Picked" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("TextField", () => {
  it("wires label, hint and error to the input", () => {
    const { rerender } = render(<TextField label="Topic" hint="Keep it short" />);
    const input = screen.getByLabelText("Topic");
    expect(input).toHaveAccessibleDescription("Keep it short");
    expect(input).not.toHaveAttribute("aria-invalid");

    rerender(<TextField label="Topic" hint="Keep it short" error="Too short" />);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Too short");
    expect(input).toHaveAccessibleDescription("Too short");
  });
});
