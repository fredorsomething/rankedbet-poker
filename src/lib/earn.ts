import "server-only";
import { PublicKey, SYSVAR_INSTRUCTIONS_PUBKEY, TransactionInstruction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { CLUSTER, USDC_MINT } from "./config";
import { ata, connection } from "./solana";

/*
 * Earn = Kamino Lend, USDC reserve of Kamino's main market (Solana mainnet).
 *
 * A deposit swaps USDC for the reserve's collateral token (kUSDC) straight into the user's own
 * wallet; there's no obligation account and nobody else can move it. The kUSDC exchange rate
 * only goes up as borrowers pay interest. Redeeming swaps it back to USDC. The house only pays
 * network fees; it never touches the funds.
 */

export const KLEND = new PublicKey("KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD");
const MAIN_MARKET = "7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF";
const MAIN_USDC_RESERVE = "D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59";
export const KAMINO_MARKET = new PublicKey(process.env.KAMINO_MARKET || MAIN_MARKET);
export const EARN_AVAILABLE = CLUSTER === "mainnet-beta" && process.env.EARN_DISABLED !== "1";

/*
 * How Kamino's interest is split. Players get the first 3% a year, the house gets the next 4%,
 * and anything above 7% is split 50/50. Below 3% players keep it all.
 */
export const EARN_SPLIT = { playerFirst: 0.03, houseNext: 0.04, aboveShare: 0.5 };
/** Where the house's share of the interest goes. */
const EARN_FEE_WALLET = process.env.EARN_FEE_WALLET || "CfuyV5sdfwhLvWbyHcuGgTa4HC6snLBZHWaJuBU3yaf4";

const NULL_PUBKEY = "nu11111111111111111111111111111111111111111";
const DEFAULT_PUBKEY = PublicKey.default.toBase58();
const SLOTS_PER_YEAR = 2 * 86_400 * 365;
const ONE_SF = BigInt(1) << BigInt(60);
const RESERVE_SIZE = 8624;

export type Reserve = {
  address: PublicKey;
  lendingMarket: PublicKey;
  liquidityMint: PublicKey;
  supplyVault: PublicKey;
  liquidityTokenProgram: PublicKey;
  collateralMint: PublicKey;
  collateralSupply: bigint;
  /** total supplied liquidity, scaled by 2^60 */
  totalSupplySf: bigint;
  borrowed: number;
  totalSupply: number;
  status: number;
  blockCtokenUsage: number;
  protocolTakeRatePct: number;
  curve: [number, number][];
  depositLimit: bigint;
  oracles: { pyth: PublicKey | null; sbPrice: PublicKey | null; sbTwap: PublicKey | null; scope: PublicKey | null };
};

function parseReserve(address: PublicKey, d: Buffer): Reserve {
  const pk = (o: number) => new PublicKey(d.subarray(o, o + 32));
  const opt = (o: number) => {
    const k = pk(o);
    const s = k.toBase58();
    return s === NULL_PUBKEY || s === DEFAULT_PUBKEY ? null : k;
  };
  const u64 = (o: number) => d.readBigUInt64LE(o);
  const u128 = (o: number) => d.readBigUInt64LE(o) + (d.readBigUInt64LE(o + 8) << BigInt(64));

  const available = u64(224);
  const borrowedSf = u128(232);
  const fees = u128(344) + u128(360) + u128(376);
  const totalSupplySf = (available << BigInt(60)) + borrowedSf - fees;

  const curve: [number, number][] = [];
  for (let i = 0; i < 11; i++) {
    const util = d.readUInt32LE(4920 + i * 8) / 10_000;
    const rate = d.readUInt32LE(4924 + i * 8) / 10_000;
    curve.push([util, rate]);
    if (util >= 1) break; // the rest of the curve is padding at 100%
  }

  return {
    address,
    lendingMarket: pk(32),
    liquidityMint: pk(128),
    supplyVault: pk(160),
    liquidityTokenProgram: pk(408),
    collateralMint: pk(2560),
    collateralSupply: u64(2592),
    totalSupplySf,
    borrowed: Number(borrowedSf / ONE_SF),
    totalSupply: Number(totalSupplySf / ONE_SF),
    status: d.readUInt8(4856),
    blockCtokenUsage: d.readUInt8(4862),
    protocolTakeRatePct: d.readUInt8(4870),
    curve,
    depositLimit: u64(5016),
    oracles: { scope: opt(5112), sbPrice: opt(5160), sbTwap: opt(5192), pyth: opt(5224) },
  };
}

let cache: { at: number; r: Reserve } | null = null;
let reserveAddress: Promise<PublicKey> | null = null;

/** The main market's USDC reserve: from env, else found on-chain once (largest USDC reserve of the market). */
function usdcReserveAddress(): Promise<PublicKey> {
  const fixed = process.env.KAMINO_USDC_RESERVE ?? (KAMINO_MARKET.toBase58() === MAIN_MARKET ? MAIN_USDC_RESERVE : "");
  if (fixed) return Promise.resolve(new PublicKey(fixed));
  if (!reserveAddress) {
    reserveAddress = (async () => {
      const accs = await connection().getProgramAccounts(KLEND, {
        commitment: "confirmed",
        filters: [{ dataSize: RESERVE_SIZE }, { memcmp: { offset: 32, bytes: KAMINO_MARKET.toBase58() } }, { memcmp: { offset: 128, bytes: USDC_MINT } }],
      });
      if (!accs.length) throw new Error("Kamino USDC reserve not found");
      const best = accs
        .map((a) => parseReserve(a.pubkey, a.account.data))
        .filter((r) => r.status === 0)
        .sort((a, b) => b.totalSupply - a.totalSupply)[0];
      if (!best) throw new Error("Kamino USDC reserve is not active");
      return best.address;
    })().catch((e) => {
      reserveAddress = null;
      throw e;
    });
  }
  return reserveAddress;
}

export async function loadReserve(maxAgeMs = 15_000): Promise<Reserve> {
  if (cache && Date.now() - cache.at < maxAgeMs) return cache.r;
  const address = await usdcReserveAddress();
  const acc = await connection().getAccountInfo(address, "confirmed");
  if (!acc) throw new Error("Kamino USDC reserve not found");
  if (!acc.owner.equals(KLEND) || acc.data.length < RESERVE_SIZE) throw new Error("Unexpected Kamino reserve account");
  const r = parseReserve(address, acc.data);
  if (!r.lendingMarket.equals(KAMINO_MARKET)) throw new Error("Kamino reserve belongs to another market");
  if (r.liquidityMint.toBase58() !== USDC_MINT) throw new Error("Kamino reserve is not the USDC reserve");
  cache = { at: Date.now(), r };
  return r;
}

/** Why deposits are not possible right now, or null. */
export function reserveBlocked(r: Reserve): string | null {
  if (r.status !== 0) return "Kamino has paused this market";
  if (r.blockCtokenUsage) return "Kamino has disabled direct deposits for this market";
  return null;
}

function borrowRate(util: number, curve: [number, number][]) {
  const u = Math.min(Math.max(util, 0), 1);
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1];
    const [x1, y1] = curve[i];
    if (u <= x1) return x1 === x0 ? y1 : y0 + ((u - x0) * (y1 - y0)) / (x1 - x0);
  }
  return curve[curve.length - 1][1];
}

/** Current supply APY as a fraction (0.05 = 5%). */
export function supplyApy(r: Reserve) {
  if (!r.totalSupply) return 0;
  const util = r.borrowed / r.totalSupply;
  const apr = util * borrowRate(util, r.curve) * (1 - r.protocolTakeRatePct / 100);
  return (1 + apr / SLOTS_PER_YEAR) ** SLOTS_PER_YEAR - 1;
}

/** The players' APY for a given Kamino APY, after the house's share (see EARN_SPLIT). */
export function playerApy(gross: number) {
  const { playerFirst, houseNext, aboveShare } = EARN_SPLIT;
  if (gross <= playerFirst) return Math.max(0, gross);
  if (gross <= playerFirst + houseNext) return playerFirst;
  return playerFirst + (gross - playerFirst - houseNext) * (1 - aboveShare);
}

/** APY players actually get right now. */
export const netApy = (r: Reserve) => playerApy(supplyApy(r));

/** micro-USDC one micro-kUSDC is worth right now (only ever goes up). */
export const ctokenRate = (r: Reserve) => Number(ctokensToUsdc(r, BigInt(1e12))) / 1e12;

const feeOwner = () => new PublicKey(EARN_FEE_WALLET);

const YEAR_MS = 365 * 86_400_000;

/**
 * The players' index: what $1 put into Earn at the start is owed back now. It grows at the players'
 * APY (Kamino's APY minus the house's share), averaged between updates. Whatever Kamino pays above
 * it is the house's, taken when kUSDC is redeemed.
 */
export async function playerIndex(r: Reserve) {
  const { db } = await import("./db");
  const sql = await db();
  const g = supplyApy(r);
  const [row] = await sql<{ idx: number; apy: number; at: Date }[]>`select idx, apy, at from earn_index where id = 1`;
  if (!row) {
    await sql`insert into earn_index (id, idx, apy, at) values (1, 1, ${g}, now()) on conflict (id) do nothing`;
    return 1;
  }
  const dt = Math.max(0, Date.now() - new Date(row.at).getTime());
  const idx = row.idx * (1 + playerApy((row.apy + g) / 2)) ** (dt / YEAR_MS);
  // save at most once a minute; a lost race just means someone else saved a moment earlier
  if (dt > 60_000) await sql`update earn_index set idx = ${idx}, apy = ${g}, at = now() where id = 1 and at = ${row.at}`;
  return idx;
}

/** A wallet's entitlement per micro-kUSDC, in player-index units. Null for positions from before fees: never charged. */
export async function earnUnits(owner: string): Promise<number | null> {
  const { db } = await import("./db");
  const sql = await db();
  const [u] = await sql<{ k: number | null }[]>`select earn_units as k from users where wallet = ${owner}`;
  return u?.k ?? null;
}

/** The house's share, per micro-kUSDC, of what the wallet's kUSDC is worth: anything above what the player is owed. */
async function feePerCtoken(owner: string, r: Reserve) {
  const k = await earnUnits(owner);
  if (k === null) return 0;
  return Math.max(0, ctokenRate(r) - k * (await playerIndex(r)));
}

/**
 * After a savings deposit of `amount` lands: the new kUSDC are owed `amount` at today's index, the
 * kUSDC already held keep what they were owed. Never throws.
 */
export async function recordEarnDeposit(userId: string, wallet: string, amount: number) {
  try {
    const { db } = await import("./db");
    const sql = await db();
    const r = await loadReserve(0);
    const idx = await playerIndex(r);
    const added = Number(usdcToCtokens(r, BigInt(amount)));
    const [held, old] = await Promise.all([earnPosition(wallet).then((p) => Number(p.ctokens)), earnUnits(wallet)]);
    const before = Math.max(0, held - added);
    // kUSDC from before fees existed count as bought today, so their past interest is never charged
    const oldK = old ?? ctokenRate(r) / idx;
    const k = before > 0 ? (oldK * before + amount / idx) / (before + added) : amount / idx / Math.max(1, added);
    await sql`update users set earn_units = ${k} where id = ${userId}`;
  } catch (e) {
    console.error("earn units", e);
  }
}

/** The house's share of the interest on `ctokens` kUSDC, in micro-USDC. */
export async function yieldFee(owner: string, r: Reserve, ctokens: bigint) {
  return Math.floor(Number(ctokens) * (await feePerCtoken(owner, r)));
}

/** USDC (micro) that `ctokens` redeem for, rounded down like the program does. */
export function ctokensToUsdc(r: Reserve, ctokens: bigint) {
  if (!r.collateralSupply) return BigInt(0);
  return (ctokens * r.totalSupplySf) / (r.collateralSupply * ONE_SF);
}

/** kUSDC needed to redeem at least `usdc` micro-USDC. */
export function usdcToCtokens(r: Reserve, usdc: bigint) {
  const num = usdc * r.collateralSupply * ONE_SF;
  return num / r.totalSupplySf + BigInt(2); // ceil + a unit of slack for rounding
}

const marketAuthority = () => PublicKey.findProgramAddressSync([Buffer.from("lma"), KAMINO_MARKET.toBuffer()], KLEND)[0];
const ctokenAta = (r: Reserve, owner: PublicKey) => getAssociatedTokenAddressSync(r.collateralMint, owner, false, TOKEN_PROGRAM_ID);
const usdcAta = (r: Reserve, owner: PublicKey) => getAssociatedTokenAddressSync(r.liquidityMint, owner, false, r.liquidityTokenProgram);

const ro = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: false });
const rw = (pubkey: PublicKey) => ({ pubkey, isSigner: false, isWritable: true });
const u64Data = (disc: number[], v: bigint) => {
  const b = Buffer.alloc(16);
  Buffer.from(disc).copy(b, 0);
  b.writeBigUInt64LE(v, 8);
  return b;
};

function refreshReserveIx(r: Reserve) {
  const o = r.oracles;
  return new TransactionInstruction({
    programId: KLEND,
    keys: [rw(r.address), ro(KAMINO_MARKET), ro(o.pyth ?? KLEND), ro(o.sbPrice ?? KLEND), ro(o.sbTwap ?? KLEND), ro(o.scope ?? KLEND)],
    data: Buffer.from([2, 218, 138, 235, 79, 201, 25, 102]),
  });
}

function depositIx(r: Reserve, owner: PublicKey, amount: bigint) {
  return new TransactionInstruction({
    programId: KLEND,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true },
      rw(r.address),
      ro(KAMINO_MARKET),
      ro(marketAuthority()),
      ro(r.liquidityMint),
      rw(r.supplyVault),
      rw(r.collateralMint),
      rw(usdcAta(r, owner)),
      rw(ctokenAta(r, owner)),
      ro(TOKEN_PROGRAM_ID),
      ro(r.liquidityTokenProgram),
      ro(SYSVAR_INSTRUCTIONS_PUBKEY),
    ],
    data: u64Data([169, 201, 30, 126, 6, 205, 102, 68], amount),
  });
}

function redeemIx(r: Reserve, owner: PublicKey, ctokens: bigint) {
  return new TransactionInstruction({
    programId: KLEND,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true },
      ro(KAMINO_MARKET),
      rw(r.address),
      ro(marketAuthority()),
      ro(r.liquidityMint),
      rw(r.collateralMint),
      rw(r.supplyVault),
      rw(ctokenAta(r, owner)),
      rw(usdcAta(r, owner)),
      ro(TOKEN_PROGRAM_ID),
      ro(r.liquidityTokenProgram),
      ro(SYSVAR_INSTRUCTIONS_PUBKEY),
    ],
    data: u64Data([234, 117, 181, 125, 185, 142, 220, 29], ctokens),
  });
}

/** Instructions to move `amount` USDC from the wallet into Kamino (escrow pays rent + fees). */
export async function depositIxs(owner: PublicKey, payer: PublicKey, amount: bigint) {
  const r = await loadReserve();
  const blocked = reserveBlocked(r);
  if (blocked) throw new Error(blocked);
  return [
    createAssociatedTokenAccountIdempotentInstruction(payer, ctokenAta(r, owner), owner, r.collateralMint, TOKEN_PROGRAM_ID),
    refreshReserveIx(r),
    depositIx(r, owner, amount),
  ];
}

/** Instructions to redeem `ctokens` kUSDC back to USDC in the wallet, then pay the house `fee` micro-USDC of the interest. */
export async function redeemIxs(owner: PublicKey, payer: PublicKey, ctokens: bigint, fee = 0) {
  const r = await loadReserve();
  const ixs = [
    createAssociatedTokenAccountIdempotentInstruction(payer, usdcAta(r, owner), owner, r.liquidityMint, r.liquidityTokenProgram),
    refreshReserveIx(r),
    redeemIx(r, owner, ctokens),
  ];
  if (fee > 0) {
    const house = await feeOwner();
    ixs.push(
      createAssociatedTokenAccountIdempotentInstruction(payer, usdcAta(r, house), house, r.liquidityMint, r.liquidityTokenProgram),
      createTransferCheckedInstruction(usdcAta(r, owner), r.liquidityMint, usdcAta(r, house), owner, BigInt(fee), 6, [], r.liquidityTokenProgram),
    );
  }
  return ixs;
}

/** The user's kUSDC balance and what it's worth in micro-USDC right now, after the house's share of the interest. */
export async function earnPosition(owner: string): Promise<{ ctokens: bigint; value: number; fee: number }> {
  if (!EARN_AVAILABLE) return { ctokens: BigInt(0), value: 0, fee: 0 };
  const r = await loadReserve();
  let ctokens = BigInt(0);
  try {
    const b = await connection().getTokenAccountBalance(ctokenAta(r, new PublicKey(owner)), "confirmed");
    ctokens = BigInt(b.value.amount);
  } catch {
    /* no kUSDC account yet */
  }
  const fee = ctokens > BigInt(0) ? await yieldFee(owner, r, ctokens).catch(() => 0) : 0;
  return { ctokens, value: Number(ctokensToUsdc(r, ctokens)) - fee, fee };
}

/**
 * If the wallet holds less than `amount` USDC, redeem the shortfall from Kamino in the same
 * transaction so buy-ins and withdrawals just work while savings are switched on.
 */
export async function fundingIxs(owner: PublicKey, payer: PublicKey, amount: number) {
  const { usdcBalance } = await import("./solana");
  const usdc = await usdcBalance(owner.toBase58());
  if (usdc >= amount || !EARN_AVAILABLE) return { ixs: [] as TransactionInstruction[], fromEarn: 0 };
  const pos = await earnPosition(owner.toBase58());
  if (pos.ctokens === BigInt(0)) return { ixs: [] as TransactionInstruction[], fromEarn: 0 };
  const r = await loadReserve(0);
  const short = amount - usdc;
  // redeem enough that the shortfall is still covered after the house's share of the interest
  const cut = await feePerCtoken(owner.toBase58(), r);
  let ctokens = BigInt(Math.ceil(short / (ctokenRate(r) - cut)) + 2);
  if (ctokens > pos.ctokens) ctokens = pos.ctokens;
  const fee = Math.floor(Number(ctokens) * cut);
  if (Number(ctokensToUsdc(r, ctokens)) - fee + usdc < amount) {
    throw new Error(`Not enough USDC (have $${((usdc + pos.value) / 1e6).toFixed(2)} including savings).`);
  }
  return { ixs: await redeemIxs(owner, payer, ctokens, fee), fromEarn: short };
}

export type Balances = { sol: number; usdc: number; ctokens: bigint; earn: number };
const balCache = new Map<string, { at: number; p: Promise<Balances> }>();
/** u64 amount of an SPL token account (offset 64), 0 if the account doesn't exist. */
const tokenAmount = (data: Buffer | undefined) => (data && data.length >= 72 ? data.readBigUInt64LE(64) : BigInt(0));

/**
 * A wallet's SOL, USDC and savings in a single RPC call (getMultipleAccounts on the wallet, its USDC
 * account and its kUSDC account). Shared for a few seconds so polling clients don't each hit the RPC.
 */
export function walletBalances(owner: string, maxAgeMs = 4_000): Promise<Balances> {
  const hit = balCache.get(owner);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.p;
  const p = (async () => {
    const pk = new PublicKey(owner);
    const r = EARN_AVAILABLE ? await loadReserve(60_000).catch(() => null) : null;
    const keys = r ? [pk, ata(pk), ctokenAta(r, pk)] : [pk, ata(pk)];
    const accs = await connection().getMultipleAccountsInfo(keys, "confirmed");
    const ctokens = r ? tokenAmount(accs[2]?.data) : BigInt(0);
    const fee = r && ctokens > BigInt(0) ? await yieldFee(owner, r, ctokens).catch(() => 0) : 0;
    return {
      sol: accs[0]?.lamports ?? 0,
      usdc: Number(tokenAmount(accs[1]?.data)),
      ctokens,
      earn: r ? Math.max(0, Number(ctokensToUsdc(r, ctokens)) - fee) : 0,
    };
  })();
  balCache.set(owner, { at: Date.now(), p });
  p.catch(() => balCache.delete(owner));
  if (balCache.size > 1000) balCache.delete(balCache.keys().next().value!);
  return p;
}

/** Spendable = wallet USDC + savings. Always read fresh: it gates buy-ins, tips and withdrawals. */
export async function spendable(owner: string) {
  const b = await walletBalances(owner, 0);
  return { usdc: b.usdc, earn: b.earn, ctokens: b.ctokens, total: b.usdc + b.earn };
}

/**
 * USDC plus savings for many wallets at once, for the balance leaderboard: 50 wallets per RPC call.
 * Savings are shown before the interest share is settled, so they can differ by a fraction of a cent.
 */
export async function manyBalances(owners: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const r = EARN_AVAILABLE ? await loadReserve(60_000).catch(() => null) : null;
  for (let i = 0; i < owners.length; i += 50) {
    const part = owners.slice(i, i + 50);
    const pks = part.map((o) => new PublicKey(o));
    const accs = await connection().getMultipleAccountsInfo([...pks.map((pk) => ata(pk)), ...(r ? pks.map((pk) => ctokenAta(r, pk)) : [])], "confirmed");
    part.forEach((o, k) => {
      const saved = r ? Number(ctokensToUsdc(r, tokenAmount(accs[part.length + k]?.data))) : 0;
      out.set(o, Number(tokenAmount(accs[k]?.data)) + saved);
    });
  }
  return out;
}
