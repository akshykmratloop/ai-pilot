import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage } from "@/lib/classroom/types";
import { ChatDock } from "./ChatDock";

afterEach(cleanup);

describe("ChatDock", () => {
  const messages: ChatMessage[] = [
    { id: "1", role: "student", text: "What is photosynthesis?" },
    { id: "2", role: "teacher", text: "Photosynthesis is the process plants use..." },
  ];

  it("renders all messages with correct roles and alignment", () => {
    const onSend = vi.fn();
    render(
      <ChatDock messages={messages} disabled={false} isBusy={false} interim="" onSend={onSend} />,
    );

    expect(screen.getByText("What is photosynthesis?")).toBeInTheDocument();
    expect(screen.getByText("Photosynthesis is the process plants use...")).toBeInTheDocument();
  });

  it("shows empty state when no messages and not disabled", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={false} isBusy={false} interim="" onSend={onSend} />);

    expect(screen.getByText(/Raise your hand or type a question any time/)).toBeInTheDocument();
  });

  it("hides empty state when disabled", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={true} isBusy={false} interim="" onSend={onSend} />);

    expect(
      screen.queryByText(/Raise your hand or type a question any time/),
    ).not.toBeInTheDocument();
  });

  it("submits trimmed text and clears field on Enter", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={false} isBusy={false} interim="" onSend={onSend} />);

    const input = screen.getByPlaceholderText("Ask Aria a question...") as HTMLInputElement;
    const submitBtn = screen.getByLabelText("Send message");
    fireEvent.change(input, { target: { value: "  How does gravity work?  " } });
    fireEvent.click(submitBtn);

    expect(onSend).toHaveBeenCalledWith("How does gravity work?");
    expect(input.value).toBe("");
  });

  it("blocks text shorter than 2 characters", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={false} isBusy={false} interim="" onSend={onSend} />);

    const input = screen.getByPlaceholderText("Ask Aria a question...") as HTMLInputElement;
    const submitBtn = screen.getByLabelText("Send message");
    fireEvent.change(input, { target: { value: "x" } });

    expect(submitBtn).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("blocks text longer than 1000 characters", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={false} isBusy={false} interim="" onSend={onSend} />);

    const input = screen.getByPlaceholderText("Ask Aria a question...") as HTMLInputElement;
    const submitBtn = screen.getByLabelText("Send message");
    const longText = "a".repeat(1001);
    fireEvent.change(input, { target: { value: longText } });

    expect(submitBtn).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("disables input when disabled prop is true", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={true} isBusy={false} interim="" onSend={onSend} />);

    const input = screen.getByPlaceholderText("Ask Aria a question...");
    expect(input).toBeDisabled();
  });

  it("disables submit when isBusy but keeps input enabled", () => {
    const onSend = vi.fn();
    render(<ChatDock messages={[]} disabled={false} isBusy={true} interim="" onSend={onSend} />);

    const input = screen.getByPlaceholderText("Ask Aria a question...");
    const submitBtn = screen.getByLabelText("Send message");

    expect(input).not.toBeDisabled();
    expect(submitBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: "test" } });
    expect(submitBtn).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("shows interim as dim italic bubble", () => {
    const onSend = vi.fn();
    render(
      <ChatDock
        messages={[]}
        disabled={false}
        isBusy={false}
        interim="partially heard text"
        onSend={onSend}
      />,
    );

    const interim = screen.getByText("partially heard text");
    expect(interim).toHaveClass("italic", "text-text-dim");
  });

  it("renders chat log with aria-live and role='log'", () => {
    const onSend = vi.fn();
    render(
      <ChatDock messages={messages} disabled={false} isBusy={false} interim="" onSend={onSend} />,
    );

    const log = screen.getByRole("log");
    expect(log).toHaveAttribute("aria-live", "polite");
  });
});
