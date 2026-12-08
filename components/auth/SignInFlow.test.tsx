import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Me, Session } from "@/lib/api/schemas";
import type { SignInStep } from "@/lib/auth/sign-in";
import { type WalletAdapter, WalletError } from "@/lib/wallet/types";
import { SignInFlow, type SignInFlowProps } from "./SignInFlow";

const wallet = (id: "freighter" | "albedo", available = true): WalletAdapter => ({
  id,
  name: id === "freighter" ? "Freighter" : "Albedo",
  kind: "test",
  installUrl: "https://example.test",
  isAvailable: async () => available,
  connect: async () => "GA",
  signTransaction: async () => "x",
});

const facilityMe = {
  account: "GBRUACPGRKXJ53YHICZU46BLUOLSL6MKXBYRH2NWWZRKQGCVF72IZIRT",
  facility: {
    accountAddress: "G",
    country: "NG",
    status: "Active",
    name: "Lagos Harbour Diagnostics",
    registeredAt: new Date(),
  },
  reader: null,
} as Me;

function setup(props: Partial<SignInFlowProps> = {}) {
  const all: SignInFlowProps = {
    wallets: [wallet("freighter"), wallet("albedo")],
    run: vi.fn(async () => ({}) as Session),
    me: undefined,
    meError: false,
    next: null,
    alreadySignedIn: false,
    onSignOut: vi.fn(),
    ...props,
  };
  return { ...render(<SignInFlow {...all} />), props: all };
}

/** Wallet buttons stay disabled until the availability check answers. */
async function walletButton(name: RegExp) {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("SignInFlow", () => {
  it("lists wallets and links to an install page for a missing one", async () => {
    setup({ wallets: [wallet("freighter", false), wallet("albedo")] });
    expect(await screen.findByRole("link", { name: /Freighter.*Not installed/ })).toHaveAttribute(
      "href",
      "https://example.test",
    );
    expect(screen.getByRole("button", { name: /Albedo/ })).toBeInTheDocument();
  });

  it("shows the request details while the wallet signs, then the record", async () => {
    let step: ((s: SignInStep) => void) | undefined;
    let finish: (() => void) | undefined;
    const run = vi.fn(
      (_w: WalletAdapter, onStep: (s: SignInStep) => void) =>
        new Promise<Session>((resolve) => {
          step = onStep;
          finish = () => resolve({} as Session);
        }),
    );
    const { rerender, props } = setup({ run });
    fireEvent.click(await walletButton(/Freighter/));
    expect(screen.getByText("Open Freighter")).toBeInTheDocument();

    act(() =>
      step?.({
        step: "sign",
        account: facilityMe.account,
        challenge: {
          homeDomain: "scanbridge.app",
          expiresAt: new Date(Date.now() + 300_000),
          serverAccount: "GS",
        },
      }),
    );
    expect(screen.getByText("Approve in Freighter")).toBeInTheDocument();
    expect(screen.getByText("scanbridge.app")).toBeInTheDocument();
    expect(screen.getByText("No")).toBeInTheDocument();

    await act(async () => finish?.());
    rerender(<SignInFlow {...props} run={run} me={facilityMe} alreadySignedIn />);
    expect(screen.getByText("Lagos Harbour Diagnostics")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your cases" })).toHaveAttribute(
      "href",
      "/facility",
    );
  });

  it("goes back to the wallet list with the reason when sign in fails", async () => {
    const run = vi.fn(async () => {
      throw new WalletError("You declined the request in your wallet.", true);
    });
    setup({ run });
    fireEvent.click(await walletButton(/Albedo/));
    expect(await screen.findByRole("alert")).toHaveTextContent("You declined the request");
  });

  it("explains a pending record instead of linking to a portal", () => {
    setup({
      alreadySignedIn: true,
      me: { ...facilityMe, facility: { ...facilityMe.facility, status: "Pending" } } as Me,
    });
    expect(screen.getByText(/once a verifier approves it/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Go to your cases" })).toBeNull();
  });

  it("explains an unregistered account", () => {
    setup({ alreadySignedIn: true, me: { account: "GA", facility: null, reader: null } });
    expect(screen.getByText(/not registered as a facility or a specialist/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up this account" })).toHaveAttribute(
      "href",
      "/register",
    );
  });
});
