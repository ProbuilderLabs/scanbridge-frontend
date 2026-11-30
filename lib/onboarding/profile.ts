// The profile a new facility or specialist types in. Its hash goes onchain
// with the registration; the API later checks the same profile hashes to it,
// so this mirrors profileSchema in scanbridge-backend exactly.
import { z } from "zod";
import { hashCanonical } from "@/lib/canonical";

export const COUNTRIES = [
  { code: "NG", name: "Nigeria" },
  { code: "GH", name: "Ghana" },
  { code: "KE", name: "Kenya" },
  { code: "ZA", name: "South Africa" },
] as const;

export const TIME_ZONES = [
  "Africa/Lagos",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Europe/London",
] as const;

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The browser's own zone when it is a real IANA name, else Lagos. */
export function defaultTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone?.includes("/") && isTimeZone(zone) ? zone : "Africa/Lagos";
}

const country = z.string().regex(/^[A-Z]{2}$/, "Choose a country.");
const name = (what: string) =>
  z.string().min(2, `Enter ${what}.`).max(120, `Keep ${what} under 120 characters.`);

export const profileSchema = z.discriminatedUnion("role", [
  z.strictObject({ role: z.literal("facility"), name: name("the facility name"), country }),
  z.strictObject({
    role: z.literal("reader"),
    displayName: name("your name"),
    country,
    licenceNumber: z
      .string()
      .min(3, "Enter your licence number.")
      .max(64, "A licence number has at most 64 characters."),
    modalities: z
      .number()
      .int()
      .refine((n) => n > 0 && (n & ~0xff) === 0, "Choose at least one kind of study."),
    timezone: z.string().max(64).refine(isTimeZone, "Choose a time zone."),
  }),
]);

export type Profile = z.infer<typeof profileSchema>;
export type FacilityProfile = Extract<Profile, { role: "facility" }>;
export type ReaderProfile = Extract<Profile, { role: "reader" }>;

/** Text fields are trimmed first, so stray spaces never change the hash. */
export function buildProfile(
  input: Profile,
): { profile: Profile } | { problems: Record<string, string> } {
  const trimmed =
    input.role === "facility"
      ? { role: input.role, name: input.name.trim(), country: input.country }
      : {
          role: input.role,
          displayName: input.displayName.trim(),
          country: input.country,
          licenceNumber: input.licenceNumber.trim(),
          modalities: input.modalities,
          timezone: input.timezone,
        };
  const parsed = profileSchema.safeParse(trimmed);
  if (parsed.success) return { profile: parsed.data };
  const problems: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0] ?? "form");
    problems[field] ??= issue.message;
  }
  return { problems };
}

/** The 32 byte profile hash the registry stores, as hex. */
export function profileHash(profile: Profile): Promise<string> {
  return hashCanonical(profile);
}

// The profile is kept until the API has it, so a closed tab after signing
// can still finish setting up without registering again.
const key = (account: string) => `scanbridge.onboarding.${account}`;

export function savePendingProfile(
  account: string,
  profile: Profile,
  storage: Storage = localStorage,
) {
  storage.setItem(key(account), JSON.stringify(profile));
}

export function loadPendingProfile(
  account: string,
  storage: Storage = localStorage,
): Profile | null {
  try {
    const parsed = profileSchema.safeParse(JSON.parse(storage.getItem(key(account)) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearPendingProfile(account: string, storage: Storage = localStorage) {
  storage.removeItem(key(account));
}
