import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hash, shortenHash } from "./Hash";

const TX = "200258b27ff143cd55ac1f3c22082b26db2a2f8f84d13976d81b54a34e418967";

describe("Hash", () => {
  const writeText = vi.fn<(_text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shortens long hashes and links to the explorer when configured", () => {
    render(<Hash value={TX} explorer="https://stellar.expert/explorer/testnet" />);
    const link = screen.getByRole("link");
    expect(link).toHaveTextContent(shortenHash(TX));
    expect(link).toHaveAttribute("href", `https://stellar.expert/explorer/testnet/tx/${TX}`);
    expect(link).toHaveAttribute("title", TX);
  });

  it("renders no link on a local network without an explorer", () => {
    render(<Hash value={TX} explorer={null} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(shortenHash(TX))).toBeInTheDocument();
  });

  it("renders no explorer link for report hashes", () => {
    render(<Hash value={TX} kind="report" explorer="https://stellar.expert/explorer/testnet" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(shortenHash(TX))).toBeInTheDocument();
  });

  it("copies the full hash and announces Copied to screen readers", async () => {
    vi.useFakeTimers();
    render(<Hash value={TX} explorer={null} />);

    const button = screen.getByRole("button", { name: "Copy hash" });
    expect(button).toHaveAttribute("type", "button");

    await act(async () => {
      fireEvent.click(button);
    });

    expect(writeText).toHaveBeenCalledWith(TX);
    expect(button).toHaveTextContent("Copied");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(2_100);
    });
    expect(button).toHaveTextContent("Copy");
    expect(screen.getByRole("status")).toHaveTextContent("");
  });
});
