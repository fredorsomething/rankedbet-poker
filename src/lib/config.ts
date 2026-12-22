export type Cluster = "mainnet-beta" | "devnet";
export const CLUSTER: Cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "devnet" ? "devnet" : "mainnet-beta";

export const USDC_MINT = CLUSTER === "devnet" ? "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" : "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDC_DECIMALS = 6;

/** Privy CAIP-2 ids */
export const SOLANA_CAIP2 = CLUSTER === "devnet" ? "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" : "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
export const PRIVY_SOLANA_CHAIN = CLUSTER === "devnet" ? ("solana:devnet" as const) : ("solana:mainnet" as const);

export const EXPLORER = (sig: string) => `https://solscan.io/tx/${sig}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
export const EXPLORER_ADDR = (a: string) => `https://solscan.io/account/${a}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;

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

export type Game = "nlh" | "plo";
export const GAME_NAMES: Record<Game, string> = { nlh: "No-Limit Hold'em", plo: "Pot-Limit Omaha" };

export type TableDef = {
  id: string;
  name: string;
  game: Game;
  sb: number;
  bb: number;
  maxSeats: number;
  minBuyin: number;
  maxBuyin: number;
  tier: "free" | "micro" | "low" | "mid" | "high";
  currency: Currency;
  /** private rooms: joined by link or code, never listed in the lobby */
  private?: boolean;
  code?: string;
  host?: string;
};

const $ = (d: number) => Math.round(d * 1e6);
const c = (n: number) => n * CHIP;

/** USDC stakes, named the standard way: NL10 / PLO10 means a $0.10 big blind. Buy-ins are 50 to 200 big blinds. */
export const STAKES = [
  { key: "2", sb: $(0.01), bb: $(0.02), tier: "micro" },
  { key: "5", sb: $(0.02), bb: $(0.05), tier: "micro" },
  { key: "10", sb: $(0.05), bb: $(0.1), tier: "low" },
  { key: "25", sb: $(0.1), bb: $(0.25), tier: "low" },
  { key: "50", sb: $(0.25), bb: $(0.5), tier: "mid" },
  { key: "100", sb: $(0.5), bb: $(1), tier: "mid" },
  { key: "200", sb: $(1), bb: $(2), tier: "high" },
] as const;
/** Free-chip stakes. Buy-ins are 20 to 100 big blinds. */
export const FREE_STAKES = [
  { key: "f10", sb: c(5), bb: c(10) },
  { key: "f20", sb: c(10), bb: c(20) },
  { key: "f100", sb: c(50), bb: c(100) },
] as const;

export const stakeName = (game: Game, bb: number) => `${game === "plo" ? "PLO" : "NL"}${Math.round(bb / 1e4)}`;

/** Private tables a player can have at once. */
export const MAX_ROOMS = 3;

/** Build a table definition for a game, currency, stake and seat count (used for both lobby tables and private rooms). */
export function makeDef(p: { id: string; game: Game; currency: Currency; stake: string; seats: number; name?: string }): TableDef | null {
  if (p.currency === "chips") {
    const st = FREE_STAKES.find((x) => x.key === p.stake);
    if (!st) return null;
    const name = p.name ?? `${p.game === "plo" ? "PLO" : "NLH"} ${st.sb / CHIP}/${st.bb / CHIP}${p.seats === 2 ? " HU" : ""}`;
    return {
      id: p.id,
      name,
      game: p.game,
      sb: st.sb,
      bb: st.bb,
      maxSeats: p.seats,
      minBuyin: st.bb * 20,
      maxBuyin: st.bb * 100,
      tier: "free",
      currency: "chips",
    };
  }
  const st = STAKES.find((x) => x.key === p.stake);
  if (!st) return null;
  const name = p.name ?? `${stakeName(p.game, st.bb)}${p.seats === 2 ? " HU" : ""}`;
  return {
    id: p.id,
    name,
    game: p.game,
    sb: st.sb,
    bb: st.bb,
    maxSeats: p.seats,
    minBuyin: st.bb * 50,
    maxBuyin: st.bb * 200,
    tier: st.tier,
    currency: "usdc",
  };
}

const T = (id: string, game: Game, currency: Currency, stake: string, seats = 6, name?: string) => makeDef({ id, game, currency, stake, seats, name })!;

// Older ids are kept so hand history and seated players carry over.
export const TABLES: TableDef[] = [
  T("rookie-1", "nlh", "usdc", "2"),
  T("rookie-2", "nlh", "usdc", "2", 6, "NL2 #2"),
  T("nl5-1", "nlh", "usdc", "5"),
  T("grinder-1", "nlh", "usdc", "10"),
  T("nl25-1", "nlh", "usdc", "25"),
  T("shark-1", "nlh", "usdc", "50"),
  T("nl100-1", "nlh", "usdc", "100"),
  T("high-1", "nlh", "usdc", "200"),
  T("duel-1", "nlh", "usdc", "5", 2),
  T("duel-2", "nlh", "usdc", "25", 2),
  T("plo5-1", "plo", "usdc", "5"),
  T("plo10-1", "plo", "usdc", "10"),
  T("plo25-1", "plo", "usdc", "25"),
  T("plo50-1", "plo", "usdc", "50"),
  T("plo100-1", "plo", "usdc", "100"),
  T("plo-hu-10", "plo", "usdc", "10", 2),
  T("free-1", "nlh", "chips", "f10"),
  T("free-2", "nlh", "chips", "f10", 6, "NLH 5/10 #2"),
  T("free-duel", "nlh", "chips", "f20", 2),
  T("free-high", "nlh", "chips", "f100"),
  T("free-plo", "plo", "chips", "f10"),
  T("free-plo-high", "plo", "chips", "f100"),
];

export const ACTION_MS = 20_000;
