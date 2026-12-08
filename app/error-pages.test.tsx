import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";
import NotFound from "./not-found";

describe("NotFound page", () => {
  it("renders the ScanBridge brand, 404 heading, and a link home", () => {
    render(<NotFound />);
    expect(screen.getByRole("link", { name: /ScanBridge/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("heading", { name: /Page not found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go home/i })).toHaveAttribute("href", "/");
  });
});

describe("ErrorPage", () => {
  it("offers Try again and a link home without exposing the raw error message", () => {
    const reset = vi.fn();
    const secret = new Error("INTERNAL_SQL_STACK_TRACE_SECRET_42");
    render(<ErrorPage error={secret} reset={reset} />);

    expect(screen.getByRole("link", { name: /ScanBridge/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("heading", { name: /Something went wrong/i })).toBeInTheDocument();
    expect(screen.queryByText(/INTERNAL_SQL_STACK_TRACE_SECRET_42/)).toBeNull();
    expect(screen.getByRole("link", { name: /Go home/i })).toHaveAttribute("href", "/");

    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(reset).toHaveBeenCalledOnce();
  });
});
