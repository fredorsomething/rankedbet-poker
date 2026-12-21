import "server-only";
import { PublicKey, SYSVAR_INSTRUCTIONS_PUBKEY, TransactionInstruction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { CLUSTER, USDC_MINT } from "./config";
import { connection } from "./solana";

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
/** The house's share of the interest players earn, in basis points (2000 = 20%). Charged when kUSDC is redeemed. */
export const EARN_FEE_BPS = Math.max(0, Math.min(5000, Math.round(Number(process.env.EARN_FEE_BPS ?? 2000)) || 0));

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

/** APY players actually get, after the house's share of the interest. */
export const netApy = (r: Reserve) => supplyApy(r) * (1 - EARN_FEE_BPS / 10_000);

/** micro-USDC one micro-kUSDC is worth right now (only ever goes up). */
export const ctokenRate = (r: Reserve) => Number(ctokensToUsdc(r, BigInt(1e12))) / 1e12;

/** Where the house's share of the interest goes. */
async function feeOwner(): Promise<PublicKey> {
  if (process.env.EARN_FEE_WALLET) return new PublicKey(process.env.EARN_FEE_WALLET);
  const { escrow } = await import("./solana");
  return (await escrow()).address;
}

/** The average rate a wallet bought its kUSDC at. Null for positions from before fees, which are never charged. */
export async function entryRate(owner: string): Promise<number | null> {
  const { db } = await import("./db");
  const sql = await db();
  const [u] = await sql<{ r: number | null }[]>`select earn_entry_rate as r from users where wallet = ${owner}`;
  return u?.r ?? null;
}

/** The house's share, per micro-kUSDC, of the interest earned since the wallet bought in. */
async function feePerCtoken(owner: string, r: Reserve) {
  if (!EARN_FEE_BPS) return 0;
  const entry = await entryRate(owner);
  if (entry === null) return 0;
  return (Math.max(0, ctokenRate(r) - entry) * EARN_FEE_BPS) / 10_000;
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

/** Spendable = wallet USDC + savings. */
export async function spendable(owner: string) {
  const { usdcBalance } = await import("./solana");
  const [usdc, pos] = await Promise.all([usdcBalance(owner), earnPosition(owner).catch(() => ({ ctokens: BigInt(0), value: 0 }))]);
  return { usdc, earn: pos.value, ctokens: pos.ctokens, total: usdc + pos.value };
}
