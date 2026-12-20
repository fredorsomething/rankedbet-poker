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

export type TableDef = {
  id: string;
  name: string;
  tagline: string;
  sb: number;
  bb: number;
  maxSeats: number;
  minBuyin: number;
  maxBuyin: number;
  tier: "micro" | "low" | "mid" | "high";
};

const $ = (d: number) => Math.round(d * 1e6);

export const TABLES: TableDef[] = [
  { id: "rookie-1", name: "Rookie Room", tagline: "Low stakes, good vibes", sb: $(0.01), bb: $(0.02), maxSeats: 6, minBuyin: $(1), maxBuyin: $(4), tier: "micro" },
  { id: "rookie-2", name: "Rookie Room II", tagline: "Overflow for the rookies", sb: $(0.01), bb: $(0.02), maxSeats: 6, minBuyin: $(1), maxBuyin: $(4), tier: "micro" },
  { id: "duel-1", name: "Duel Pit", tagline: "Heads-up. One on one.", sb: $(0.02), bb: $(0.05), maxSeats: 2, minBuyin: $(2), maxBuyin: $(10), tier: "micro" },
  { id: "grinder-1", name: "Grinder Den", tagline: "Where the volume lives", sb: $(0.05), bb: $(0.1), maxSeats: 6, minBuyin: $(5), maxBuyin: $(20), tier: "low" },
  { id: "duel-2", name: "Duel Pit Deluxe", tagline: "Heads-up, bigger blinds", sb: $(0.1), bb: $(0.25), maxSeats: 2, minBuyin: $(10), maxBuyin: $(50), tier: "low" },
  { id: "shark-1", name: "Shark Tank", tagline: "Bring your A game", sb: $(0.25), bb: $(0.5), maxSeats: 6, minBuyin: $(25), maxBuyin: $(100), tier: "mid" },
  { id: "high-1", name: "High Roller Suite", tagline: "Big blinds. Bigger pots.", sb: $(1), bb: $(2), maxSeats: 6, minBuyin: $(100), maxBuyin: $(400), tier: "high" },
];

export const ACTION_MS = 20_000;
