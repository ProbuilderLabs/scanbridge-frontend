import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Report, StoredReport } from "@/lib/api/schemas";
import { reportHash } from "@/lib/report/model";
import { READER } from "@/test/fixtures";
import { ReportPending, ReportView } from "./ReportView";

const report: Report = {
  version: 1,
  caseId: "1050",
  modality: 1,
  reader: READER,
  technique: "PA erect chest",
  findings: [
    { label: "Lungs", text: "Right apical pneumothorax, 2 cm rim." },
    { label: "Heart", text: "Normal size." },
  ],
  impression: "Right pneumothorax. Recommend urgent review.",
  critical: true,
  signedAt: "2026-12-08T10:00:00.000Z",
};

const stored = (r: Report = report): StoredReport => ({
  report: r,
  reportHash: "c".repeat(64),
  onchainHash: "c".repeat(64),
  verified: true,
  acknowledgedAt: null,
  acknowledgedBy: null,
});

describe("ReportView", () => {
  it("shows the report, the critical banner and a match with the contract", async () => {
    render(
      <ReportView stored={stored()} onchainHash={await reportHash(report)} signedBy="Dr Ama" />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Critical finding");
    expect(await screen.findByText(/Matches the fingerprint/)).toBeInTheDocument();
    expect(screen.getByText("Lungs")).toBeInTheDocument();
    expect(screen.getByText("Right pneumothorax. Recommend urgent review.")).toBeInTheDocument();
    expect(screen.getByText(/Signed by Dr Ama on/)).toBeInTheDocument();
  });

  it("warns when the text does not hash to the onchain value, whatever the API says", async () => {
    render(<ReportView stored={stored()} onchainHash={"0".repeat(64)} signedBy="Dr Ama" />);
    expect(await screen.findByText(/does not match the fingerprint/)).toBeInTheDocument();
  });

  it("leaves out empty sections and the banner for routine reports", async () => {
    const plain = { ...report, critical: false, technique: "", findings: [] };
    render(
      <ReportView stored={stored(plain)} onchainHash={await reportHash(plain)} signedBy="Dr Ama" />,
    );
    await screen.findByText(/Matches the fingerprint/);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Technique")).toBeNull();
    expect(screen.queryByText("Findings")).toBeNull();
  });
});

describe("critical finding acknowledgement", () => {
  it("asks the facility to acknowledge, in one tap", async () => {
    const onAcknowledge = vi.fn();
    render(
      <ReportView
        stored={stored()}
        onchainHash={await reportHash(report)}
        signedBy="Dr Ama"
        onAcknowledge={onAcknowledge}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "I have acted on this" }));
    expect(onAcknowledge).toHaveBeenCalledOnce();
  });

  it("shows progress and a failure while recording", async () => {
    const { rerender } = render(
      <ReportView
        stored={stored()}
        onchainHash={null}
        signedBy="Dr Ama"
        onAcknowledge={vi.fn()}
        acknowledging={{ busy: true }}
      />,
    );
    expect(screen.getByRole("button", { name: /Recording/ })).toBeDisabled();
    rerender(
      <ReportView
        stored={stored()}
        onchainHash={null}
        signedBy="Dr Ama"
        onAcknowledge={vi.fn()}
        acknowledging={{ busy: false, error: "Could not reach ScanBridge." }}
      />,
    );
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Could not reach ScanBridge.");
    await screen.findByText(/does not match/);
  });

  it("records who acknowledged and when, without alarming again", async () => {
    render(
      <ReportView
        stored={{
          ...stored(),
          acknowledgedAt: new Date("2026-12-08T03:00:00.000Z"),
          acknowledgedBy: "GBRUACPGRKXJ53YHICZU46BLUOLSL6MKXBYRH2NWWZRKQGCVF72IZIRT",
        }}
        onchainHash={await reportHash(report)}
        signedBy="Dr Ama"
        onAcknowledge={vi.fn()}
      />,
    );
    await screen.findByText(/Matches the fingerprint/);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "I have acted on this" })).toBeNull();
    expect(screen.getByText(/Acknowledged .* by GBRU…ZIRT\./)).toBeInTheDocument();
  });
});

describe("ReportPending", () => {
  it("loads, then offers a retry", () => {
    const retry = vi.fn();
    const { rerender } = render(<ReportPending failed={false} onRetry={retry} />);
    expect(screen.getByRole("status")).toHaveTextContent("Opening the report");
    rerender(<ReportPending failed onRetry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
  });
});
