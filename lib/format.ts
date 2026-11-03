// USDC on Stellar has 7 decimals; the API returns amounts as integer strings.
const USDC_DECIMALS = 7n;
const UNIT = 10n ** USDC_DECIMALS;

/** "250000000" -> "25.00". Keeps two decimals, more only when they matter. */
export function formatUsdc(raw: string | bigint): string {
  const value = typeof raw === "bigint" ? raw : BigInt(raw);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / UNIT;
  const fraction = (abs % UNIT).toString().padStart(Number(USDC_DECIMALS), "0");
  const trimmed = fraction.replace(/0+$/, "").padEnd(2, "0");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${grouped}.${trimmed}`;
}

/** "25.5" -> 255000000n. Throws on more than 7 decimals or bad input. */
export function parseUsdc(text: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(text.trim());
  if (!match) throw new Error("enter an amount like 25 or 25.50");
  const [, whole = "0", fraction = ""] = match;
  return BigInt(whole) * UNIT + BigInt(fraction.padEnd(Number(USDC_DECIMALS), "0"));
}

/** The reader's share after the network fee. */
export function readerShare(price: bigint, feeBps: number): bigint {
  return price - (price * BigInt(feeBps)) / 10_000n;
}

/** GBRUACPG...IZIRT -> GBRU…ZIRT */
export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}

/** Milliseconds to "1 d 23 h", "2 h 41 m", "11:42" (under an hour), or "0:00". */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, "0")} m`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Seconds to a short human duration: "38 min", "2.5 h", "3 d". */
export function formatDuration(seconds: number): string {
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min`;
  if (seconds < 86_400) return `${Number((seconds / 3600).toFixed(1))} h`;
  return `${Number((seconds / 86_400).toFixed(1))} d`;
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** "2 Dec" */
export function formatDay(date: Date): string {
  return DAY.format(date);
}

/** "2 Dec, 14:02" */
export function formatDayTime(date: Date): string {
  return `${DAY.format(date)}, ${TIME.format(date)}`;
}
