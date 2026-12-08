import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import { ChainError } from "@/lib/chain/open-case";
import type { PendingCase } from "@/lib/intake/pending";
import { type NewCaseActions, NewCaseForm } from "./NewCaseForm";

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

const pdf = () =>
  new File([new TextEncoder().encode("%PDF-1.7 strip")], "ecg.pdf", { type: "application/pdf" });
const jpeg = () =>
  new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda])], "film.jpg");

function setup(over: Partial<NewCaseActions> = {}, resume: PendingCase | null = null) {
  const actions: NewCaseActions = {
    upload: vi.fn(async () => ({ studyId: "s1", studyHash: "ab".repeat(32) })),
    open: vi.fn(async (_input, onStep) => {
      onStep("sign");
      return { caseId: "1051" };
    }),
    link: vi.fn(async () => undefined),
    done: vi.fn(),
    discard: vi.fn(async () => undefined),
    ...over,
  };
  render(<NewCaseForm actions={actions} walletName="Freighter" resume={resume} />);
  return actions;
}

const addFiles = (files: File[]) =>
  fireEvent.change(screen.getByLabelText("Choose files"), { target: { files } });

const fund = () =>
  screen.getByRole("button", { name: /^(Upload and fund|Try again|Attach the study again)/ });

describe("NewCaseForm", () => {
  it("opens an ECG case end to end with the question and tier windows", async () => {
    const actions = setup();
    fireEvent.click(screen.getByRole("button", { name: "12 lead ECG" }));
    fireEvent.click(screen.getByRole("button", { name: /STAT/ }));
    expect(screen.getByLabelText("Reading fee (USDC)")).toHaveValue("25");
    fireEvent.change(screen.getByLabelText("Clinical question for the reader"), {
      target: { value: "Palpitations. AF?" },
    });
    addFiles([pdf()]);

    expect(await screen.findByRole("button", { name: "Check ecg.pdf first" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Upload and fund 25.00 USDC" }));

    await waitFor(() => expect(actions.done).toHaveBeenCalledWith("1051"));
    expect(actions.upload).toHaveBeenCalledWith(
      { modality: 2, urgency: "Stat", price: "25", region: "", question: "Palpitations. AF?" },
      [expect.any(File)],
      expect.any(Function),
    );
    expect(actions.open).toHaveBeenCalledWith(
      {
        modality: 2,
        urgency: "Stat",
        price: 250_000_000n,
        studyHash: "ab".repeat(32),
        claimWindow: 3600,
        reportWindow: 3600,
      },
      expect.any(Function),
    );
    expect(actions.link).toHaveBeenCalledWith("s1", "1051");
  });

  it("keeps an edited price when the urgency changes and refuses one below the minimum", async () => {
    setup();
    const price = screen.getByLabelText("Reading fee (USDC)");
    fireEvent.change(price, { target: { value: "0.5" } });
    expect(screen.getByText("The minimum is 1.00 USDC.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Urgent/ }));
    expect(price).toHaveValue("0.5");
    fireEvent.change(price, { target: { value: "abc" } });
    expect(screen.getByText("Enter an amount like 25 or 25.50.")).toBeInTheDocument();
  });

  it("refuses a PDF for an X-ray and shows the painter for a photo", async () => {
    setup();
    addFiles([pdf(), jpeg()]);
    expect(
      await screen.findByText("A PDF cannot be sent for a Chest and limb X-ray."),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /film.jpg/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check film.jpg first" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Remove ecg.pdf" }));
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Upload and fund 12.00 USDC" })).toBeEnabled();
  });

  it("retries after a declined signature without uploading twice", async () => {
    const open = vi
      .fn()
      .mockRejectedValueOnce(new ChainError("declined", "You declined the request in your wallet."))
      .mockResolvedValueOnce({ caseId: "77" });
    const actions = setup({ open });
    fireEvent.click(screen.getByRole("button", { name: "12 lead ECG" }));
    addFiles([pdf()]);
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(fund());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You declined the request in your wallet.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("does not send them twice");
    expect(screen.getByLabelText("Clinical question for the reader")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(actions.done).toHaveBeenCalledWith("77"));
    expect(actions.upload).toHaveBeenCalledTimes(1);
  });

  it("only retries the link once the case exists", async () => {
    const link = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network down."))
      .mockResolvedValueOnce(undefined);
    const actions = setup({ link });
    fireEvent.click(screen.getByRole("button", { name: "12 lead ECG" }));
    addFiles([pdf()]);
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(fund());
    fireEvent.click(await screen.findByRole("button", { name: "Attach the study again" }));
    await waitFor(() => expect(actions.done).toHaveBeenCalledWith("1051"));
    expect(actions.open).toHaveBeenCalledTimes(1);
  });

  it("shows upload progress and keeps what arrived when the line drops", async () => {
    let fail = true;
    const upload = vi.fn(async (_draft, _files, onProgress: (n: number, t: number) => void) => {
      onProgress(40, 100);
      if (fail) {
        fail = false;
        throw new Error("Could not reach ScanBridge.");
      }
      return { studyId: "s1", studyHash: "ab".repeat(32) };
    });
    const actions = setup({ upload });
    fireEvent.click(screen.getByRole("button", { name: "12 lead ECG" }));
    addFiles([pdf()]);
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(fund());

    expect(await screen.findByRole("alert")).toHaveTextContent("trying again sends only the rest");
    expect(screen.getByRole("button", { name: "Discard and start again" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(actions.done).toHaveBeenCalledWith("1051"));
    expect(upload.mock.calls[1]?.[1]).toEqual([]);
  });

  it("carries on a case kept on this device", async () => {
    const resume: PendingCase = {
      version: 1,
      account: "GFAC",
      savedAt: Date.now(),
      modality: 2,
      urgency: "Urgent",
      price: "18",
      region: "",
      question: "AF?",
      files: [
        { name: "ecg.pdf", type: "application/pdf", size: 2048, uploadId: "u1", done: false },
      ],
      studyId: null,
      studyHash: null,
      caseId: null,
    };
    const actions = setup({}, resume);
    expect(screen.getByText("Unfinished on this device")).toBeInTheDocument();
    expect(screen.getByText("ecg.pdf")).toBeInTheDocument();
    expect(screen.getByLabelText("Clinical question for the reader")).toHaveValue("AF?");
    fireEvent.click(screen.getByRole("button", { name: "Upload and fund 18.00 USDC" }));
    await waitFor(() => expect(actions.done).toHaveBeenCalledWith("1051"));
    expect(actions.upload).toHaveBeenCalledWith(
      expect.objectContaining({ urgency: "Urgent" }),
      [],
      expect.any(Function),
    );
  });

  it("only attaches the study when the kept case was already paid", async () => {
    const resume: PendingCase = {
      version: 1,
      account: "GFAC",
      savedAt: Date.now(),
      modality: 1,
      urgency: "Routine",
      price: "12",
      region: "",
      question: "",
      files: [{ name: "a.jpg", type: "image/jpeg", size: 10, uploadId: "u1", done: true }],
      studyId: "s7",
      studyHash: "cd".repeat(32),
      caseId: "88",
    };
    const actions = setup({}, resume);
    expect(screen.getByText(/Paid as case #88/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Discard and start again" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Attach the study to case #88" }));
    await waitFor(() => expect(actions.link).toHaveBeenCalledWith("s7", "88"));
    expect(actions.upload).not.toHaveBeenCalled();
    expect(actions.open).not.toHaveBeenCalled();
  });

  it("walks a phone through one step at a time", async () => {
    setup();
    expect(screen.getByText("Step 1 of 3 · What needs reading")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next: files" }));
    expect(screen.getByText("Step 2 of 3 · Files")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next: pay" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "12 lead ECG" }));
    addFiles([pdf()]);
    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Next: pay" }));
    expect(screen.getByText("Step 3 of 3 · Pay")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Step 2 of 3 · Files")).toBeInTheDocument();
  });

  it("carries on by itself when the connection comes back", async () => {
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(0, "network", "Could not reach ScanBridge."))
      .mockResolvedValueOnce({ studyId: "s1", studyHash: "ab".repeat(32) });
    const actions = setup({ upload });
    fireEvent.click(screen.getByRole("button", { name: "12 lead ECG" }));
    addFiles([pdf()]);
    fireEvent.click(await screen.findByRole("checkbox"));

    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    fireEvent.click(fund());
    expect(await screen.findByText(/No signal. Nothing is lost/)).toBeInTheDocument();

    onLine.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(actions.done).toHaveBeenCalledWith("1051"));
    expect(upload).toHaveBeenCalledTimes(2);
    onLine.mockRestore();
  });
});
