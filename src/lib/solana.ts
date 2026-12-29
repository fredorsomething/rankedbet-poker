import "server-only";
import { randomInt } from "crypto";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import bs58 from "bs58";
import { CLUSTER, USDC_DECIMALS, USDC_MINT } from "./config";
import { db } from "./db";
import { privyCreateSolanaWallet, privySignSolanaTransaction } from "./privy";

const MINT = new PublicKey(USDC_MINT);

const PUBLIC_RPC = CLUSTER === "devnet" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com";
export const RPC_URL = process.env.SOLANA_RPC_URL || PUBLIC_RPC;
// Sent with every RPC request, so a provider key limited to our domain accepts server calls too.
const RPC_HEADERS = { Origin: "https://rankedbet.com", Referer: "https://rankedbet.com/" };

let refusedUntil = 0;
/**
 * POST to our RPC provider; if it refuses the key (401/403), use the public endpoint for the next
 * 5 minutes so the game keeps working, and log it.
 */
export async function rpcFetch(body: string, signal?: AbortSignal): Promise<Response> {
  const init = { method: "POST", headers: { "content-type": "application/json", ...RPC_HEADERS }, body, signal, cache: "no-store" as const };
  if (RPC_URL !== PUBLIC_RPC && Date.now() > refusedUntil) {
    const r = await fetch(RPC_URL, init);
    if (r.status !== 401 && r.status !== 403) return r;
    refusedUntil = Date.now() + 5 * 60_000;
    console.error(`RPC provider refused the request (${r.status}); using the public endpoint for 5 minutes`);
  }
  return fetch(PUBLIC_RPC, init);
}

let _conn: Connection | null = null;
export function connection() {
  if (!_conn)
    _conn = new Connection(RPC_URL, {
      commitment: "confirmed",
      fetch: (async (_url: string, init?: RequestInit) => rpcFetch(String(init?.body ?? ""), init?.signal ?? undefined)) as unknown as typeof fetch,
    });
  return _conn;
}

export function isValidAddress(a: string) {
  try {
    const pk = new PublicKey(a);
    return PublicKey.isOnCurve(pk.toBytes());
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Escrow (house) wallet: holds chips in play, pays all network fees. */
/* ------------------------------------------------------------------ */

type Escrow = { address: PublicKey; sign: (tx: Transaction) => Promise<Transaction>; kind: "local" | "privy" };
let _escrow: Promise<Escrow> | null = null;

function loadLocalKey(): Keypair | null {
  const raw = process.env.ESCROW_SECRET_KEY;
  if (!raw) return null;
  const bytes = raw.trim().startsWith("[") ? Uint8Array.from(JSON.parse(raw)) : bs58.decode(raw.trim());
  return Keypair.fromSecretKey(bytes);
}

async function resolveEscrow(): Promise<Escrow> {
  const kp = loadLocalKey();
  if (kp) {
    return {
      kind: "local",
      address: kp.publicKey,
      sign: async (tx) => {
        tx.partialSign(kp);
        return tx;
      },
    };
  }
  // Privy server wallet (keys never leave Privy's secure enclave)
  const sql = await db();
  let id = process.env.PRIVY_ESCROW_WALLET_ID || "";
  let address = "";
  if (!id) {
    const rows = await sql<{ key: string; value: string }[]>`select key, value from kv where key in ('escrow_wallet_id','escrow_wallet_address')`;
    id = rows.find((r) => r.key === "escrow_wallet_id")?.value || "";
    address = rows.find((r) => r.key === "escrow_wallet_address")?.value || "";
    if (!id) {
      // create once, guarded by an advisory lock so concurrent cold starts don't make two
      await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(424242)`;
        const again = await tx<{ value: string }[]>`select value from kv where key = 'escrow_wallet_id'`;
        if (again.length) {
          id = again[0].value;
          const a = await tx<{ value: string }[]>`select value from kv where key = 'escrow_wallet_address'`;
          address = a[0]?.value || "";
          return;
        }
        const w = await privyCreateSolanaWallet();
        id = w.id;
        address = w.address;
        await tx`insert into kv (key, value) values ('escrow_wallet_id', ${id}), ('escrow_wallet_address', ${address})`;
      });
    }
  }
  if (!address) {
    const a = process.env.PRIVY_ESCROW_WALLET_ADDRESS;
    if (!a) throw new Error("PRIVY_ESCROW_WALLET_ADDRESS must be set with PRIVY_ESCROW_WALLET_ID");
    address = a;
  }
  const walletId = id;
  return {
    kind: "privy",
    address: new PublicKey(address),
    sign: async (tx) => {
      const ser = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
      const signed = await privySignSolanaTransaction(walletId, ser);
      const out = Transaction.from(Buffer.from(signed, "base64"));
      if (out.serializeMessage().toString("base64") !== tx.serializeMessage().toString("base64")) {
        throw new Error("Escrow signer altered the transaction");
      }
      return out;
    },
  };
}

export function escrow(): Promise<Escrow> {
  if (!_escrow)
    _escrow = resolveEscrow().catch((e) => {
      _escrow = null;
      throw e;
    });
  return _escrow;
}

/* ------------------------------ helpers ------------------------------ */

export const ata = (owner: PublicKey) => getAssociatedTokenAddressSync(MINT, owner, false);

/**
 * The small random amounts make every transaction unique. Without them, two transfers of the same
 * amount built on the same blockhash would be one and the same transaction, with one signature.
 */
function budget(units = 80_000): TransactionInstruction[] {
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units: units + randomInt(2_000) }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: Number(process.env.PRIORITY_MICROLAMPORTS || 100_000) + randomInt(10_000) }),
  ];
}

async function baseTx(feePayer: PublicKey, ixs: TransactionInstruction[], units?: number) {
  const { blockhash, lastValidBlockHeight } = await connection().getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight });
  tx.add(...budget(units), ...ixs);
  return { tx, lastValidBlockHeight };
}

export async function usdcBalance(owner: string): Promise<number> {
  try {
    const r = await connection().getTokenAccountBalance(ata(new PublicKey(owner)), "confirmed");
    return Number(r.value.amount);
  } catch {
    return 0; // token account doesn't exist yet
  }
}

export async function solBalance(owner: string): Promise<number> {
  return connection().getBalance(new PublicKey(owner), "confirmed");
}

let gasCache: { at: number; v: number } | null = null;
/** The escrow's SOL (it pays every fee), re-read at most once a minute. */
export async function escrowSol(): Promise<number> {
  if (gasCache && Date.now() - gasCache.at < 60_000) return gasCache.v;
  const v = await solBalance((await escrow()).address.toBase58());
  gasCache = { at: Date.now(), v };
  return v;
}

/**
 * A transaction the user signs while the escrow pays the fee. Returns the unsigned
 * transaction for the user to sign and the exact message we expect back.
 */
export async function buildUserTx(ixs: TransactionInstruction[], units?: number) {
  const e = await escrow();
  const { tx, lastValidBlockHeight } = await baseTx(e.address, ixs, units);
  return {
    transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
    message: tx.serializeMessage().toString("base64"),
    lastValidBlockHeight,
  };
}

/**
 * A user-signed USDC transfer where the escrow pays the fee. If the wallet is short and
 * the user has savings in Kamino, the missing amount is redeemed in the same transaction.
 */
export async function buildUserTransfer(from: string, to: string, amount: number) {
  const { fundingIxs } = await import("./earn");
  const e = await escrow();
  const fromPk = new PublicKey(from);
  const toPk = new PublicKey(to);
  const pull = await fundingIxs(fromPk, e.address, amount);
  return buildUserTx(
    [
      ...pull.ixs,
      createAssociatedTokenAccountIdempotentInstruction(e.address, ata(toPk), toPk, MINT),
      createTransferCheckedInstruction(ata(fromPk), MINT, ata(toPk), fromPk, BigInt(amount), USDC_DECIMALS),
    ],
    pull.ixs.length ? 300_000 : undefined,
  );
}

/** Check a user-signed transfer matches what we built, co-sign as fee payer, broadcast. */
/** `lastValidBlockHeight` comes from when we built the transaction: it isn't part of the signed bytes. */
export async function cosignAndSend(signedB64: string, expectedMessage: string, signer: string, lastValidBlockHeight: number) {
  const tx = Transaction.from(Buffer.from(signedB64, "base64"));
  if (tx.serializeMessage().toString("base64") !== expectedMessage) throw new Error("Transaction was modified");
  const signerPk = new PublicKey(signer);
  const userSig = tx.signatures.find((s) => s.publicKey.equals(signerPk));
  if (!userSig?.signature) throw new Error("Missing wallet signature");
  if (!tx.verifySignatures(false)) throw new Error("Invalid signature");
  const e = await escrow();
  const full = await e.sign(tx);
  const signature = bs58.encode(full.signature!);
  return { signature, raw: full.serialize(), lastValidBlockHeight: Number(lastValidBlockHeight), blockhash: tx.recentBlockhash! };
}

/** Escrow -> user USDC transfer (cashing out chips). Signature is known before broadcast. */
export async function buildPayout(to: string, amount: number) {
  const e = await escrow();
  const toPk = new PublicKey(to);
  const { tx } = await baseTx(e.address, [
    createAssociatedTokenAccountIdempotentInstruction(e.address, ata(toPk), toPk, MINT),
    createTransferCheckedInstruction(ata(e.address), MINT, ata(toPk), e.address, BigInt(amount), USDC_DECIMALS),
  ]);
  const full = await e.sign(tx);
  return {
    signature: bs58.encode(full.signature!),
    raw: full.serialize(),
    lastValidBlockHeight: tx.lastValidBlockHeight!,
    blockhash: tx.recentBlockhash!,
  };
}

/**
 * Send and wait for "confirmed" by polling signature status over plain HTTP. (web3.js's
 * confirmTransaction waits on a websocket, which serverless functions and our RPC provider don't
 * keep open, so it used to hang until the blockhash expired, a minute or more.) Re-sends every
 * couple of seconds while waiting. Throws "Still confirming" after ~40s; callers then check the
 * outcome and leave it to reconcile().
 */
export async function broadcastAndConfirm(p: { raw: Buffer | Uint8Array; signature: string; blockhash: string; lastValidBlockHeight: number }) {
  const conn = connection();
  await conn.sendRawTransaction(p.raw, { skipPreflight: false, maxRetries: 0 });
  const until = Date.now() + 40_000;
  for (let i = 1; Date.now() < until; i++) {
    await new Promise((r) => setTimeout(r, i < 6 ? 500 : 1000));
    const st = (await conn.getSignatureStatuses([p.signature])).value[0];
    if (st?.err) throw new Error(`Transaction failed: ${JSON.stringify(st.err)}`);
    if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return;
    if (!st && i % 4 === 0) await conn.sendRawTransaction(p.raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
    if (i % 10 === 0 && (await conn.getBlockHeight("confirmed")) > p.lastValidBlockHeight) throw new Error("Transaction expired before it landed");
  }
  throw new Error("Still confirming");
}

/** 'confirmed' | 'failed' | 'expired' (never landed, safe to retry) | 'pending' */
export async function signatureOutcome(signature: string, lastValidBlockHeight: number | null) {
  const conn = connection();
  const st = await conn.getSignatureStatuses([signature], { searchTransactionHistory: true });
  const s = st.value[0];
  if (s) {
    if (s.err) return "failed" as const;
    if (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized") return "confirmed" as const;
    return "pending" as const;
  }
  if (lastValidBlockHeight !== null) {
    const h = await conn.getBlockHeight("confirmed");
    if (h > lastValidBlockHeight + 10) return "expired" as const;
  }
  return "pending" as const;
}
