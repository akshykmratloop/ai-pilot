import { strings } from "@aipilot/protocol";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TopicLauncher } from "./TopicLauncher";
import { topicMessages } from "./validateTopic";

/** Rendered without a `LangProvider`, so the context default applies: English. */
const MESSAGES = topicMessages(strings("en").launcher);

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock }) }));

function setup() {
  render(<TopicLauncher />);
  const input = screen.getByLabelText("What do you want to learn?") as HTMLInputElement;
  const submit = screen.getByRole("button", { name: "Start class" });
  return { input, submit };
}

function submitTopic(input: HTMLInputElement, submit: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
  fireEvent.click(submit);
}

describe("TopicLauncher", () => {
  beforeEach(() => pushMock.mockReset());
  afterEach(cleanup);

  it("rejects a topic that is too short and keeps focus on the field", () => {
    const { input, submit } = setup();
    submitTopic(input, submit, "a");
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.tooShort);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("rejects a topic longer than 200 characters", () => {
    const { input, submit } = setup();
    submitTopic(input, submit, "x".repeat(201));
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.tooLong);
    expect(pushMock).not.toHaveBeenCalled();
  });

  // Markup is no longer stripped, so '<div>...' is a perfectly valid 27-character topic.
  // What the field still refuses is text with no visible character in it at all.
  it("rejects a topic with nothing visible in it", () => {
    const { input, submit } = setup();
    submitTopic(input, submit, "\u200B\uFEFF\u00AD");
    expect(screen.getByRole("alert")).toHaveTextContent(MESSAGES.nothingVisible);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("accepts a topic containing angle brackets and keeps them", () => {
    const { input, submit } = setup();
    submitTopic(input, submit, "Why is 5 < 10?");
    expect(screen.getByRole("alert")).toHaveTextContent("");
    expect(pushMock).toHaveBeenCalledTimes(1);
    const url = new URL(pushMock.mock.calls[0]?.[0] as string, "http://localhost");
    expect(url.searchParams.get("topic")).toBe("Why is 5 < 10?");
  });

  it("clears the error live once the topic becomes valid", () => {
    const { input, submit } = setup();
    submitTopic(input, submit, "a");
    fireEvent.change(input, { target: { value: "Why is the sky blue?" } });
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("fills and focuses the input when an example chip is picked", () => {
    const { input } = setup();
    fireEvent.click(screen.getByRole("button", { name: "How do magnets work?" }));
    expect(input.value).toBe("How do magnets work?");
    expect(input).toHaveFocus();
  });

  /**
   * The classroom is a screen of the single `/` route now (\u00A73.11), so the launcher adds search
   * params to `/` rather than navigating to `/classroom`. Pushing `/classroom` would bounce through
   * a server redirect back to `/?...` on every class start.
   */
  it("defaults to the primary level and pushes the room URL on submit", () => {
    const { input, submit } = setup();
    expect(screen.getByRole("radio", { name: /Primary/ })).toHaveAttribute("aria-checked", "true");
    submitTopic(input, submit, "  How do\u200B plants   make food?  ");
    expect(pushMock).toHaveBeenCalledTimes(1);
    const href = pushMock.mock.calls[0]?.[0] as string;
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("topic")).toBe("How do plants make food?");
    expect(url.searchParams.get("level")).toBe("primary");
    expect(submit).toHaveAttribute("aria-busy", "true");
  });

  it("carries the chosen level into the URL", () => {
    const { input, submit } = setup();
    fireEvent.click(screen.getByRole("radio", { name: /High school/ }));
    submitTopic(input, submit, "Why do we have seasons?");
    const href = pushMock.mock.calls[0]?.[0] as string;
    expect(href).toBe("/?topic=Why%20do%20we%20have%20seasons%3F&level=senior&lang=en&style=auto");
  });

  it("moves the level with arrow keys", () => {
    setup();
    const primary = screen.getByRole("radio", { name: /Primary/ });
    fireEvent.keyDown(primary, { key: "ArrowRight" });
    const middle = screen.getByRole("radio", { name: /Middle school/ });
    expect(middle).toHaveAttribute("aria-checked", "true");
    expect(middle).toHaveFocus();
  });

  /**
   * Pressing Start class means a NEW class, even for the topic that is still open (K8, 1.12).
   *
   * Resume covers the cases where the student chose nothing — a reload, an API restart, a deep
   * link — and this is the one place where they did choose. Without clearing the key, re-picking
   * the same topic would drop them back into the old class for up to the lesson TTL, and a
   * different style would have no effect at all, because the style is deliberately not part of
   * the resume match: the launcher's choice can be `auto` while the class was taught in a
   * resolved style, so matching it would mismatch on every reload and buy a paid lesson each time.
   */
  it("forgets the remembered class, so re-picking a topic starts a fresh one", () => {
    window.sessionStorage.setItem(
      "aria.lesson",
      JSON.stringify({
        lessonId: "550e8400-e29b-41d4-a716-446655440000",
        step: 2,
        topic: "How do plants make food?",
        level: "primary",
      }),
    );
    const { input, submit } = setup();

    submitTopic(input, submit, "How do plants make food?");

    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("aria.lesson")).toBeNull();
  });
});
