import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/schemas";
import { isActive, PortalShell } from "./PortalShell";
import { RequireRole } from "./RequireRole";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/facility/cases/12",
}));

const auth = { status: "signed-in", signOut: vi.fn() };
let me: { isPending: boolean; isError: boolean; data?: Me; refetch: () => void };
vi.mock("@/lib/auth/AuthProvider", () => ({
  useAuth: () => auth,
  useMe: () => me,
}));

const facility = (status: "Active" | "Pending") =>
  ({
    account: "GBRUACPGRKXJ53YHICZU46BLUOLSL6MKXBYRH2NWWZRKQGCVF72IZIRT",
    facility: {
      accountAddress: "G",
      country: "NG",
      status,
      name: "Lagos Harbour",
      registeredAt: new Date(),
    },
    reader: null,
  }) as Me;

describe("RequireRole", () => {
  beforeEach(() => {
    auth.status = "signed-in";
    replace.mockClear();
    me = { isPending: false, isError: false, data: facility("Active"), refetch: vi.fn() };
  });

  it("sends a signed out visitor to sign in and back", () => {
    auth.status = "signed-out";
    render(<RequireRole portal="facility">{() => "inside"}</RequireRole>);
    expect(replace).toHaveBeenCalledWith("/sign-in?next=%2Ffacility%2Fcases%2F12");
    expect(screen.queryByText("inside")).toBeNull();
  });

  it("shows a loading state while the account loads", () => {
    me = { ...me, isPending: true, data: undefined };
    render(<RequireRole portal="facility">{() => "inside"}</RequireRole>);
    expect(screen.getByRole("status")).toHaveTextContent("Loading your account");
  });

  it("lets an active facility in", () => {
    render(<RequireRole portal="facility">{(m) => `inside ${m.facility?.name}`}</RequireRole>);
    expect(screen.getByText("inside Lagos Harbour")).toBeInTheDocument();
  });

  it("keeps out the wrong role and pending records", () => {
    const { unmount } = render(<RequireRole portal="reader">{() => "inside"}</RequireRole>);
    expect(screen.getByText("This area is for verified specialists")).toBeInTheDocument();
    expect(screen.getByText("This account has no specialist record.")).toBeInTheDocument();
    unmount();

    me = { ...me, data: facility("Pending") };
    render(<RequireRole portal="facility">{() => "inside"}</RequireRole>);
    expect(screen.getByText(/Your record is pending/)).toBeInTheDocument();
    expect(screen.queryByText("inside")).toBeNull();
  });

  it("offers a retry when the account fails to load", () => {
    me = { ...me, isError: true, data: undefined };
    render(<RequireRole portal="facility">{() => "inside"}</RequireRole>);
    screen.getByRole("button", { name: "Try again" }).click();
    expect(me.refetch).toHaveBeenCalled();
  });
});

describe("PortalShell", () => {
  const items = [
    {
      href: "/facility",
      label: "Cases",
      match: (p: string) => p.startsWith("/facility/cases") || p === "/facility",
    },
    { href: "/facility/new", label: "New case" },
  ];

  it("marks the current section, including nested pages", () => {
    render(
      <PortalShell
        label="Facility"
        items={items}
        name="Lagos Harbour"
        detail="Facility · NG"
        account={facility("Active").account}
      >
        page
      </PortalShell>,
    );
    expect(screen.getByRole("link", { name: "Cases" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "New case" })).not.toHaveAttribute("aria-current");
    expect(screen.getByText("GBRU…ZIRT")).toBeInTheDocument();
  });

  it("matches exact paths without a matcher", () => {
    expect(isActive({ href: "/facility/new", label: "x" }, "/facility/new")).toBe(true);
    expect(isActive({ href: "/facility/new", label: "x" }, "/facility")).toBe(false);
  });
});
