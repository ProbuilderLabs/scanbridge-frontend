import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import type { Me } from "@/lib/api/schemas";
import { ChainError } from "@/lib/chain/send";
import type { Profile } from "@/lib/onboarding/profile";
import {
  initialView,
  type RegisterActions,
  RegisterFlow,
  type RegisterFlowProps,
} from "./RegisterFlow";

const ACCOUNT = "GC4KXRNHTCUGDZPR6OZ3Y5GRXUEDWUZVZ3L7SRYGVDOQECN3MLGKQ7WD";
const empty: Me = { account: ACCOUNT, facility: null, reader: null };
const facilityRecord = (status: "Pending" | "Active") => ({
  accountAddress: ACCOUNT,
  country: "NG",
  status,
  name: "Lagos Harbour Diagnostics",
  registeredAt: new Date(),
});
const readerRecord = (available: boolean) => ({
  accountAddress: ACCOUNT,
  status: "Active" as const,
  available,
  modalities: 3,
  licenseExpiry: null,
  completed: 0,
  claimExpired: 0,
  disputesLost: 0,
  disputesWon: 0,
  displayName: "Dr Adaeze Okafor",
  timezone: "Africa/Lagos",
  registeredAt: new Date(),
});
const facilityProfile: Profile = {
  role: "facility",
  name: "Lagos Harbour Diagnostics",
  country: "NG",
};

function actions(overrides: Partial<RegisterActions> = {}): RegisterActions {
  return {
    register: vi.fn(async () => ({})),
    submit: vi.fn(async () => ({ status: "Active" })),
    refreshMe: vi.fn(),
    hasUsdc: vi.fn(async () => false),
    addUsdc: vi.fn(async () => ({})),
    goAvailable: vi.fn(async () => ({})),
    ...overrides,
  };
}

function setup(props: Partial<RegisterFlowProps> = {}) {
  const all: RegisterFlowProps = {
    account: ACCOUNT,
    me: empty,
    pending: null,
    autoApprove: true,
    walletName: "Freighter",
    registryId: "CBGYJ4IZRCXSBH37LJGBG5SCCXYIUEZ2DSOG3YYSZNLOZIGSSEB5VXSW",
    faucetUrl: "https://faucet.circle.com",
    actions: actions(),
    onSignOut: vi.fn(),
    ...props,
  };
  const view = render(<RegisterFlow {...all} />);
  return {
    ...view,
    props: all,
    rerender: (p: Partial<RegisterFlowProps>) => view.rerender(<RegisterFlow {...all} {...p} />),
  };
}

describe("RegisterFlow", () => {
  it("registers a facility, sends its details and lands on the finished record", async () => {
    const acts = actions();
    const { rerender } = setup({ actions: acts });

    fireEvent.click(screen.getByRole("button", { name: /Register a facility/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign" }));
    expect(screen.getByText("Enter the facility name.")).toBeInTheDocument();
    expect(acts.register).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Facility name"), {
      target: { value: "  Lagos Harbour Diagnostics " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign" }));

    await screen.findByRole("heading", { name: "Getting you approved" });
    expect(acts.register).toHaveBeenCalledWith(facilityProfile, expect.any(Function));
    expect(acts.submit).toHaveBeenCalledWith(facilityProfile);
    expect(screen.getByText(/Testnet demo/)).toBeInTheDocument();

    rerender({ me: { ...empty, facility: facilityRecord("Active") }, actions: acts });
    expect(await screen.findByRole("heading", { name: "You're registered" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your cases" })).toHaveAttribute(
      "href",
      "/facility",
    );
    expect(screen.getByRole("link", { name: /Open faucet/ })).toHaveAttribute(
      "href",
      "https://faucet.circle.com",
    );
  });

  it("asks a specialist for a licence and at least one kind of study", async () => {
    const acts = actions();
    setup({ actions: acts });
    fireEvent.click(screen.getByRole("button", { name: /Apply as a specialist/ }));
    fireEvent.change(screen.getByLabelText("Name facilities see"), {
      target: { value: "Dr Adaeze Okafor" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign" }));
    expect(screen.getByText("Enter your licence number.")).toBeInTheDocument();
    expect(screen.getByText("Choose at least one kind of study.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Licence number"), { target: { value: "MDCN/R/1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "12 lead ECG" }));
    fireEvent.change(screen.getByLabelText("Your time zone"), {
      target: { value: "Africa/Accra" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign" }));
    await waitFor(() => expect(acts.register).toHaveBeenCalled());
    expect(acts.register).toHaveBeenCalledWith(
      {
        role: "reader",
        displayName: "Dr Adaeze Okafor",
        country: "NG",
        licenceNumber: "MDCN/R/1",
        modalities: 2,
        timezone: "Africa/Accra",
      },
      expect.any(Function),
    );
  });

  it("shows what the wallet is asked to sign, and a refusal with a way back", async () => {
    let fail: (e: Error) => void = () => {};
    const acts = actions({
      register: vi.fn((_p, onStep) => {
        onStep("sign");
        return new Promise((_, reject) => {
          fail = reject;
        });
      }),
    });
    setup({ actions: acts });
    fireEvent.click(screen.getByRole("button", { name: /Register a facility/ }));
    fireEvent.change(screen.getByLabelText("Facility name"), { target: { value: "Lagos" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue to sign" }));

    expect(
      await screen.findByRole("heading", { name: "Approve in Freighter" }),
    ).toBeInTheDocument();
    expect(screen.getByText("register_facility")).toBeInTheDocument();
    expect(screen.getByText("Registry CBGY…VXSW")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Waiting for your signature/ })).toBeDisabled();

    await act(async () => fail(new ChainError("declined", "You declined in the wallet.")));
    expect(screen.getByRole("alert")).toHaveTextContent("You declined in the wallet.");
    expect(acts.submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Facility name")).toBeInTheDocument();
  });

  it("finishes a sign up left half way on this device without registering again", async () => {
    const acts = actions();
    setup({
      actions: acts,
      me: { ...empty, facility: facilityRecord("Pending") },
      pending: facilityProfile,
    });
    await waitFor(() => expect(acts.submit).toHaveBeenCalledWith(facilityProfile));
    expect(acts.register).not.toHaveBeenCalled();
  });

  it("explains details that do not match the registration", async () => {
    const acts = actions({
      submit: vi.fn(async () => {
        throw new ApiError(422, "mismatch", "profile does not match");
      }),
    });
    setup({
      actions: acts,
      me: { ...empty, facility: facilityRecord("Pending") },
      pending: facilityProfile,
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/do not match the ones this wallet/);
    fireEvent.click(screen.getByRole("button", { name: "Edit details" }));
    expect(screen.getByLabelText("Facility name")).toBeInTheDocument();
  });

  it("tells a pending record without the demo verifier that a person checks it", () => {
    setup({ autoApprove: false, me: { ...empty, facility: facilityRecord("Pending") } });
    expect(screen.getByRole("heading", { name: "Registration received" })).toBeInTheDocument();
    expect(screen.getByText(/A verifier checks it/)).toBeInTheDocument();
  });

  it("offers to finish a demo registration made on another device", () => {
    setup({ me: { ...empty, facility: facilityRecord("Pending") } });
    fireEvent.click(screen.getByRole("button", { name: "Enter your details" }));
    expect(screen.getByLabelText("Facility name")).toBeInTheDocument();
  });

  it("lets a new specialist accept USDC and go available", async () => {
    const acts = actions();
    setup({ actions: acts, me: { ...empty, reader: readerRecord(false) } });
    expect(screen.getByRole("heading", { name: "You're approved" })).toBeInTheDocument();
    expect(screen.getByText(/X-ray, ECG/)).toBeInTheDocument();

    fireEvent.click(await screen.findByRole("button", { name: "Add USDC" }));
    await waitFor(() => expect(acts.addUsdc).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Go available" }));
    await waitFor(() => expect(acts.goAvailable).toHaveBeenCalled());
    await waitFor(() => expect(screen.getAllByText("Done")).toHaveLength(2));
    expect(acts.refreshMe).toHaveBeenCalled();
  });

  it("marks USDC done when the wallet already holds the trustline", async () => {
    setup({
      actions: actions({ hasUsdc: async () => true }),
      me: { ...empty, facility: facilityRecord("Active") },
    });
    expect(await screen.findByText("Done")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add USDC" })).not.toBeInTheDocument();
  });
});

describe("initialView", () => {
  it("prefers a finished record, then an unfinished sign up, then the start", () => {
    expect(initialView({ ...empty, facility: facilityRecord("Active") }, null)).toEqual({
      name: "done",
      role: "facility",
    });
    expect(
      initialView({ ...empty, facility: facilityRecord("Pending") }, facilityProfile),
    ).toMatchObject({ name: "approving" });
    expect(initialView(empty, facilityProfile)).toEqual({ name: "choose" });
    expect(initialView({ ...empty, facility: facilityRecord("Pending") }, null)).toEqual({
      name: "waiting",
      role: "facility",
    });
    expect(initialView(empty, null)).toEqual({ name: "choose" });
  });
});
