import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";
import NotFound from "./not-found";

afterEach(cleanup);

describe("not-found page", () => {
  it("renders a friendly message with a way home inside the fixed shell", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("That page wandered off.");
    expect(screen.getByRole("link", { name: "Back to the classroom" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("main")).toHaveClass("scroll-region");
  });
});

describe("error boundary page", () => {
  it("offers a retry that calls reset and a link home, and shows the digest", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reset = vi.fn();
    const error = Object.assign(new Error("boom"), { digest: "abc123" });
    render(<ErrorPage error={error} reset={reset} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Something went wrong in class.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Pick a new topic" })).toHaveAttribute("href", "/");
    expect(screen.getByText(/Reference: abc123/)).toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith("[classroom] route error", "abc123");
    consoleError.mockRestore();
  });
});
