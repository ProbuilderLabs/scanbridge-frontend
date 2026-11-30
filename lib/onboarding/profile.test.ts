import { beforeEach, describe, expect, it } from "vitest";
import {
  buildProfile,
  clearPendingProfile,
  loadPendingProfile,
  type Profile,
  profileHash,
  savePendingProfile,
} from "./profile";

const facility = { role: "facility", name: "  Lagos Harbour Diagnostics ", country: "NG" } as const;
const reader = {
  role: "reader",
  displayName: "Dr Adaeze Okafor",
  country: "NG",
  licenceNumber: " MDCN/R/12345",
  modalities: 3,
  timezone: "Africa/Lagos",
} as const;

function built(input: Profile): Profile {
  const result = buildProfile(input);
  if (!("profile" in result)) throw new Error(JSON.stringify(result.problems));
  return result.profile;
}

describe("buildProfile", () => {
  it("trims text so stray spaces never change the hash", () => {
    expect(built(facility)).toEqual({
      role: "facility",
      name: "Lagos Harbour Diagnostics",
      country: "NG",
    });
    expect(built(reader)).toMatchObject({ licenceNumber: "MDCN/R/12345" });
  });

  it("names each field that needs fixing", () => {
    const result = buildProfile({
      ...reader,
      displayName: " ",
      licenceNumber: "1",
      modalities: 0,
      timezone: "Mars/Olympus",
    });
    expect(result).toEqual({
      problems: {
        displayName: "Enter your name.",
        licenceNumber: "Enter your licence number.",
        modalities: "Choose at least one kind of study.",
        timezone: "Choose a time zone.",
      },
    });
    expect(buildProfile({ ...facility, country: "" })).toEqual({
      problems: { country: "Choose a country." },
    });
  });
});

describe("profileHash", () => {
  it("matches hashCanonical in scanbridge-backend", async () => {
    // Computed with packages/crypto hashCanonical for the same profiles.
    expect(await profileHash(built(facility))).toBe(
      "127aa27500a58ebc02f05fe6d8a5ceae0aee375e5186d3090266285d6bb396e1",
    );
    expect(await profileHash(built(reader))).toBe(
      "538b30789a237b40f56848181aff1baa6b2b87c13ebe86e62f0e1fbd13d55d90",
    );
  });
});

describe("pending profile", () => {
  const account = "GC3KRNHTCUGDZPR6OZ3Y5GRXUEDWUZVZ3L7SRYGVDOQECN3MLGKEDYWP";
  beforeEach(() => localStorage.clear());

  it("keeps the profile per account until it is cleared", () => {
    const profile = built(reader);
    savePendingProfile(account, profile);
    expect(loadPendingProfile(account)).toEqual(profile);
    expect(loadPendingProfile("GOTHER")).toBeNull();
    clearPendingProfile(account);
    expect(loadPendingProfile(account)).toBeNull();
  });

  it("ignores anything stored that is not a profile", () => {
    localStorage.setItem(`scanbridge.onboarding.${account}`, "{not json");
    expect(loadPendingProfile(account)).toBeNull();
    localStorage.setItem(`scanbridge.onboarding.${account}`, '{"role":"admin"}');
    expect(loadPendingProfile(account)).toBeNull();
  });
});
