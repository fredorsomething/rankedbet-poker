export type Cluster = "mainnet-beta" | "devnet";
export const CLUSTER: Cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "devnet" ? "devnet" : "mainnet-beta";

export const USDC_MINT =
  CLUSTER === "devnet" ? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" : "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;

/** Privy CAIP-2 ids */
export const SOLANA_CAIP2 =
  CLUSTER === "devnet" ? "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" : "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
export const PRIVY_SOLANA_CHAIN = CLUSTER === "devnet" ? ("solana:devnet" as const) : ("solana:mainnet" as const);

export const EXPLORER = (sig: string) =>
  `https://solscan.io/tx/${sig}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
export const EXPLORER_ADDR = (a: string) =>
  `https://solscan.io/account/${a}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;

export const PRIVY_APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID || "";

export const usd = (micro: number) => micro / 1e6;
export function fmtUsd(micro: number, opts: { sign?: boolean } = {}) {
  const v = micro / 1e6;
  const abs = Math.abs(v);
  const digits = abs > 0 && abs < 1 ? 2 : 2;
  const s = abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (opts.sign) return `${v >= 0 ? "+" : "-"}$${s}`;
  return `${v < 0 ? "-" : ""}$${s}`;
}

/** One play chip in internal units, so the engine's integer maths is the same for both currencies. */
export const CHIP = 1_000_000;
/** Free chips a player can claim once per UTC day. */
export const DAILY_CHIPS = 1000 * CHIP;

export function fmtChips(v: number, opts: { sign?: boolean } = {}) {
  const c = Math.round(v / CHIP);
  const s = Math.abs(c).toLocaleString("en-US");
  if (opts.sign) return `${c >= 0 ? "+" : "-"}${s}`;
  return `${c < 0 ? "-" : ""}${s}`;
}

export type Currency = "usdc" | "chips";

/** Format an amount in a table's currency: "$1.25" or "1,250" (callers add the chip icon). */
export function fmtAmt(v: number, currency: Currency = "usdc", opts: { sign?: boolean } = {}) {
  return currency === "chips" ? fmtChips(v, opts) : fmtUsd(v, opts);
}

export const isFree = (t: { currency?: Currency }) => t.currency === "chips";

export type TableDef = {
  id: string;
  name: string;
  tagline: string;
  sb: number;
  bb: number;
  maxSeats: number;
  minBuyin: number;
  maxBuyin: number;
  tier: "free" | "micro" | "low" | "mid" | "high";
  currency: Currency;
};

const $ = (d: number) => Math.round(d * 1e6);
const c = (n: number) => n * CHIP;

export const TABLES: TableDef[] = [
  { id: "free-1", name: "Free Roll", tagline: "Free chips. Real cards.", sb: c(5), bb: c(10), maxSeats: 6, minBuyin: c(200), maxBuyin: c(1000), tier: "free", currency: "chips" },
  { id: "free-2", name: "Free Roll II", tagline: "More seats, still free", sb: c(5), bb: c(10), maxSeats: 6, minBuyin: c(200), maxBuyin: c(1000), tier: "free", currency: "chips" },
  { id: "free-duel", name: "Free Duel", tagline: "Heads-up practice", sb: c(10), bb: c(20), maxSeats: 2, minBuyin: c(400), maxBuyin: c(1000), tier: "free", currency: "chips" },
  { id: "free-high", name: "Free High Roller", tagline: "For chip stackers", sb: c(50), bb: c(100), maxSeats: 6, minBuyin: c(2000), maxBuyin: c(10000), tier: "free", currency: "chips" },
  { id: "rookie-1", name: "Rookie Room", tagline: "Low stakes, good vibes", sb: $(0.01), bb: $(0.02), maxSeats: 6, minBuyin: $(1), maxBuyin: $(4), tier: "micro", currency: "usdc" },
  { id: "rookie-2", name: "Rookie Room II", tagline: "Overflow for the rookies", sb: $(0.01), bb: $(0.02), maxSeats: 6, minBuyin: $(1), maxBuyin: $(4), tier: "micro", currency: "usdc" },
  { id: "duel-1", name: "Duel Pit", tagline: "Heads-up. One on one.", sb: $(0.02), bb: $(0.05), maxSeats: 2, minBuyin: $(2), maxBuyin: $(10), tier: "micro", currency: "usdc" },
  { id: "grinder-1", name: "Grinder Den", tagline: "Where the volume lives", sb: $(0.05), bb: $(0.1), maxSeats: 6, minBuyin: $(5), maxBuyin: $(20), tier: "low", currency: "usdc" },
  { id: "duel-2", name: "Duel Pit Deluxe", tagline: "Heads-up, bigger blinds", sb: $(0.1), bb: $(0.25), maxSeats: 2, minBuyin: $(10), maxBuyin: $(50), tier: "low", currency: "usdc" },
  { id: "shark-1", name: "Shark Tank", tagline: "Bring your A game", sb: $(0.25), bb: $(0.5), maxSeats: 6, minBuyin: $(25), maxBuyin: $(100), tier: "mid", currency: "usdc" },
  { id: "high-1", name: "High Roller Suite", tagline: "Big blinds. Bigger pots.", sb: $(1), bb: $(2), maxSeats: 6, minBuyin: $(100), maxBuyin: $(400), tier: "high", currency: "usdc" },
];

export const ACTION_MS = 20_000;
