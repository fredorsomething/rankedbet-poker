import "server-only";
import { db, type UserRow } from "./db";
import { bad } from "./api";
import { PublicKey } from "@solana/web3.js";
import {
  EARN_AVAILABLE,
  ctokenRate,
  ctokensToUsdc,
  depositIxs,
  earnPosition,
  entryRate,
  loadReserve,
  redeemIxs,
  reserveBlocked,
  spendable,
  usdcToCtokens,
  yieldFee,
} from "./earn";
import {
  broadcastAndConfirm,
  buildPayout,
  buildUserTransfer,
  buildUserTx,
  cosignAndSend,
  escrow,
  isValidAddress,
  signatureOutcome,
  solBalance,
  usdcBalance,
} from "./solana";
import { TABLES, isFree } from "./config";
import type { TableState } from "./poker/engine";

type Profile = UserRow & { username: string; wallet: string };

/* ============================== BUY-IN ============================== */

export async function prepareBuyIn(u: Profile, tableId: string, seatIdx: number, amount: number) {
  // lazy import to avoid a cycle (game -> payments -> game)
  const { withTable, reserveSeatIn } = await import("./game");
  const bal = await spendable(u.wallet);
  if (bal.total < amount) throw bad(`Not enough USDC in your wallet (have $${(bal.total / 1e6).toFixed(2)}). Deposit first.`);
  const e = await escrow();
  const gas = await solBalance(e.address.toBase58());
  if (gas < 5_000_000) throw bad("The house fee wallet is low on SOL. Please try again shortly.");

  await withTable(tableId, (s, cfg, _fx, now) => reserveSeatIn(s, cfg, u, seatIdx, amount, now));
  try {
    const t = await buildUserTransfer(u.wallet, e.address.toBase58(), amount);
    const sql = await db();
    const [d] = await sql<{ id: string }[]>`
      insert into deposits (user_id, table_id, seat, amount, message, last_valid_height)
      values (${u.id}, ${tableId}, ${seatIdx}, ${amount}, ${t.message}, ${t.lastValidBlockHeight}) returning id`;
    return { depositId: d.id, transaction: t.transaction };
  } catch (err) {
    await releaseReservation(tableId, u.id);
    throw err;
  }
}

async function releaseReservation(tableId: string, userId: string) {
  const { withTable } = await import("./game");
  await withTable(tableId, (s) => {
    const i = s.seats.findIndex((x) => x && x.userId === userId && x.status === "reserved");
    if (i >= 0) s.seats[i] = null;
  }).catch(() => {});
}

export async function completeBuyIn(u: Profile, depositId: string, signedTx: string) {
  const { withTable } = await import("./game");
  const sql = await db();
  const [d] = await sql<{ id: string; table_id: string; seat: number; amount: number; message: string; last_valid_height: number }[]>`
    update deposits set status = 'submitting', updated_at = now()
    where id = ${depositId} and user_id = ${u.id} and status = 'created' returning *`;
  if (!d) throw bad("Buy-in not found or already submitted");

  let sent: Awaited<ReturnType<typeof cosignAndSend>>;
  try {
    sent = await cosignAndSend(signedTx, d.message, u.wallet, d.last_valid_height);
  } catch (err) {
    await sql`update deposits set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${d.id}`;
    await releaseReservation(d.table_id, u.id);
    throw bad((err as Error).message);
  }
  await sql`update deposits set status = 'sent', signature = ${sent.signature}, last_valid_height = ${sent.lastValidBlockHeight}, updated_at = now() where id = ${d.id}`;
  // keep the seat while we wait for confirmation
  await withTable(d.table_id, (s, _c, _fx, now) => {
    const seat = s.seats.find((x) => x && x.userId === u.id && x.status === "reserved");
    if (seat) seat.reservedUntil = now + 150_000;
  });

  let landed = false;
  try {
    await broadcastAndConfirm(sent);
    landed = true;
  } catch (err) {
    const outcome = await signatureOutcome(sent.signature, sent.lastValidBlockHeight).catch(() => "pending" as const);
    if (outcome === "confirmed") landed = true;
    else if (outcome === "failed" || outcome === "expired") {
      await sql`update deposits set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${d.id} and status = 'sent'`;
      await releaseReservation(d.table_id, u.id);
      throw bad(`Deposit failed: ${(err as Error).message}`);
    } else {
      await sql`update deposits set status = 'unknown', updated_at = now() where id = ${d.id} and status = 'sent'`;
      throw bad("Deposit is still confirming. If it lands, your chips are refunded to your wallet automatically.");
    }
  }
  if (!landed) throw bad("Deposit failed");

  return withTable(d.table_id, async (s, _cfg, fx, now, tx) => {
    const [claimed] = await tx`update deposits set status = 'credited', updated_at = now() where id = ${d.id} and status in ('sent','unknown') returning id`;
    if (!claimed) return { seated: false, signature: sent.signature };
    const seat = s.seats[d.seat];
    if (seat && seat.userId === u.id && seat.status === "reserved") {
      seat.status = "active";
      seat.reservedUntil = null;
      seat.stack = d.amount;
      seat.lastSeen = now;
      const def = TABLES.find((t) => t.id === d.table_id);
      if (def?.tier === "high") await tx`update users set badges = badges || '{high_roller}'::text[] where id = ${u.id} and not ('high_roller' = any(badges))`;
      return { seated: true, signature: sent.signature };
    }
    // seat was lost while confirming: send the money straight back
    fx.payouts.push({ userId: u.id, wallet: u.wallet, amount: d.amount, reason: "refund" });
    return { seated: false, signature: sent.signature };
  });
}

/* ============================== PAYOUTS ============================== */

export async function processPayouts(ids?: string[]) {
  const sql = await db();
  const rows = ids?.length
    ? await sql<{ id: string }[]>`select id from payouts where id = any(${ids}::uuid[]) and status in ('pending','failed')`
    : await sql<
        { id: string }[]
      >`select id from payouts where status = 'pending' or (status = 'failed' and attempts < 12 and updated_at < now() - interval '30 seconds') order by created_at limit 20`;
  for (const { id } of rows) await sendPayout(id).catch((e) => console.error("payout", id, e));
}

async function sendPayout(id: string) {
  const sql = await db();
  const [p] = await sql<{ id: string; wallet: string; amount: number }[]>`
    update payouts set status = 'sending', attempts = attempts + 1, updated_at = now()
    where id = ${id} and status in ('pending','failed') returning id, wallet, amount`;
  if (!p) return;
  let built: Awaited<ReturnType<typeof buildPayout>>;
  try {
    built = await buildPayout(p.wallet, p.amount);
  } catch (err) {
    // nothing was signed or sent: safe to retry later
    await sql`update payouts set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${id}`;
    return;
  }
  await sql`update payouts set signature = ${built.signature}, last_valid_height = ${built.lastValidBlockHeight}, updated_at = now() where id = ${id}`;
  try {
    await broadcastAndConfirm(built);
    await sql`update payouts set status = 'sent', error = null, updated_at = now() where id = ${id}`;
  } catch (err) {
    // leave as 'sending' with its signature; reconcile() decides once the blockhash expires
    await sql`update payouts set error = ${(err as Error).message}, updated_at = now() where id = ${id}`;
  }
}

/* ============================ WITHDRAWALS ============================ */

export async function prepareWithdraw(u: Profile, destination: string, amount: number) {
  if (!isValidAddress(destination)) throw bad("Enter a valid Solana wallet address");
  if (destination === u.wallet) throw bad("That's your own wallet");
  if (!Number.isInteger(amount) || amount < 1_000_000) throw bad("Minimum withdrawal is $1");
  const bal = await spendable(u.wallet);
  if (amount > bal.total) throw bad("Amount exceeds your wallet balance");
  const sql = await db();
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from withdrawals where user_id = ${u.id} and status in ('sent','confirmed') and created_at > now() - interval '24 hours'`;
  if (n >= 5) throw bad("Withdrawal limit reached (5 per 24h)");
  const e = await escrow();
  const t = await buildUserTransfer(u.wallet, destination, amount);
  const [w] = await sql<{ id: string }[]>`
    insert into withdrawals (user_id, destination, amount, message, last_valid_height)
    values (${u.id}, ${destination}, ${amount}, ${t.message}, ${t.lastValidBlockHeight}) returning id`;
  void e;
  return { withdrawalId: w.id, transaction: t.transaction };
}

export async function completeWithdraw(u: Profile, withdrawalId: string, signedTx: string) {
  const sql = await db();
  const [w] = await sql<{ id: string; message: string; last_valid_height: number }[]>`
    update withdrawals set status = 'submitting', updated_at = now()
    where id = ${withdrawalId} and user_id = ${u.id} and status = 'created' returning id, message, last_valid_height`;
  if (!w) throw bad("Withdrawal not found or already submitted");
  let sent: Awaited<ReturnType<typeof cosignAndSend>>;
  try {
    sent = await cosignAndSend(signedTx, w.message, u.wallet, w.last_valid_height);
  } catch (err) {
    await sql`update withdrawals set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${w.id}`;
    throw bad((err as Error).message);
  }
  await sql`update withdrawals set status = 'sent', signature = ${sent.signature}, updated_at = now() where id = ${w.id}`;
  await settle("withdrawals", w.id, sent);
  return { signature: sent.signature };
}

/* ============================== SAVINGS ============================== */

const MIN_EARN_DEPOSIT = 1_000_000;

export async function setEarn(u: Profile, on: boolean) {
  if (on && !EARN_AVAILABLE) throw bad("Savings aren't available on this network");
  const sql = await db();
  await sql`update users set earn_on = ${on} where id = ${u.id}`;
  return { on };
}

/** 'deposit': idle wallet USDC (all, or `amount`) into Kamino. 'withdraw': `amount` (or all) back to the wallet. */
export async function prepareEarn(u: Profile, kind: "deposit" | "withdraw", amount: number | "all") {
  if (!EARN_AVAILABLE) throw bad("Savings aren't available on this network");
  const sql = await db();
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from earn_txs where user_id = ${u.id} and status <> 'created' and created_at > now() - interval '1 hour'`;
  if (n >= 30) throw bad("Too many savings moves this hour. Try again later.");
  const e = await escrow();
  const gas = await solBalance(e.address.toBase58());
  if (gas < 5_000_000) throw bad("The house fee wallet is low on SOL. Please try again shortly.");
  const owner = new PublicKey(u.wallet);
  const bal = await spendable(u.wallet);
  const r = await loadReserve(0);
  let ixs;
  let recorded: number;
  let fee = 0;
  if (kind === "deposit") {
    const blocked = reserveBlocked(r);
    if (blocked) throw bad(blocked);
    const amt = amount === "all" ? bal.usdc : Math.min(Math.round(amount), bal.usdc);
    if (amt < MIN_EARN_DEPOSIT) throw bad("You need at least $1 of idle USDC to move into savings");
    ixs = await depositIxs(owner, e.address, BigInt(amt));
    recorded = amt;
  } else {
    if (bal.ctokens === BigInt(0)) throw bad("Nothing in savings");
    let ctokens = bal.ctokens;
    if (amount !== "all" && amount < bal.earn) {
      ctokens = usdcToCtokens(r, BigInt(Math.round(amount)));
      if (ctokens > bal.ctokens) ctokens = bal.ctokens;
    }
    // the house keeps its share of the interest these kUSDC earned; the player gets the rest
    fee = await yieldFee(u.wallet, r, ctokens);
    recorded = Number(ctokensToUsdc(r, ctokens)) - fee;
    ixs = await redeemIxs(owner, e.address, ctokens, fee);
  }
  const t = await buildUserTx(ixs, 300_000);
  const [row] = await sql<{ id: string }[]>`
    insert into earn_txs (user_id, kind, amount, fee, message, last_valid_height)
    values (${u.id}, ${kind}, ${recorded}, ${fee}, ${t.message}, ${t.lastValidBlockHeight}) returning id`;
  return { earnId: row.id, transaction: t.transaction, amount: recorded, fee };
}

export async function completeEarn(u: Profile, earnId: string, signedTx: string) {
  const sql = await db();
  const [w] = await sql<{ id: string; message: string; last_valid_height: number; kind: string; amount: number }[]>`
    update earn_txs set status = 'submitting', updated_at = now()
    where id = ${earnId} and user_id = ${u.id} and status = 'created' and created_at > now() - interval '2 minutes'
    returning id, message, last_valid_height, kind, amount`;
  if (!w) throw bad("Savings transaction not found or expired");
  let sent: Awaited<ReturnType<typeof cosignAndSend>>;
  try {
    sent = await cosignAndSend(signedTx, w.message, u.wallet, w.last_valid_height);
  } catch (err) {
    await sql`update earn_txs set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${w.id}`;
    throw bad((err as Error).message);
  }
  await sql`update earn_txs set status = 'sent', signature = ${sent.signature}, updated_at = now() where id = ${w.id}`;
  await settle("earn_txs", w.id, sent);
  if (w.kind === "deposit") await recordEarnEntry(u.id, u.wallet, w.amount);
  return { signature: sent.signature };
}

/**
 * After a savings deposit lands, fold it into the player's average entry rate: the new kUSDC count
 * at today's rate, the kUSDC they already held at their old average. Never throws.
 */
async function recordEarnEntry(userId: string, wallet: string, amount: number) {
  try {
    const sql = await db();
    const r = await loadReserve(0);
    const rate = ctokenRate(r);
    const added = Number(usdcToCtokens(r, BigInt(amount)));
    const [held, old] = await Promise.all([earnPosition(wallet).then((p) => Number(p.ctokens)), entryRate(wallet)]);
    const before = Math.max(0, held - added);
    // positions from before fees existed count as bought today, so their past interest is never charged
    const next = before > 0 && old !== null ? (old * before + rate * added) / (before + added) : rate;
    await sql`update users set earn_entry_rate = ${next} where id = ${userId}`;
  } catch (e) {
    console.error("earn entry rate", e);
  }
}

/**
 * Broadcast a co-signed transaction and record how it ended. If confirming errors out we look the
 * signature up before calling it failed: it often landed anyway.
 */
async function settle(table: "withdrawals" | "earn_txs", id: string, sent: Awaited<ReturnType<typeof cosignAndSend>>) {
  const sql = await db();
  try {
    await broadcastAndConfirm(sent);
  } catch (err) {
    const o = await signatureOutcome(sent.signature, sent.lastValidBlockHeight).catch(() => "pending" as const);
    if (o !== "confirmed") {
      const failed = o === "failed" || o === "expired";
      await sql`update ${sql(table)} set status = ${failed ? "failed" : "sent"}, error = ${(err as Error).message}, updated_at = now() where id = ${id}`;
      throw bad(failed ? `Transaction failed: ${(err as Error).message}` : "Still confirming on Solana. Your balance will update in a moment.");
    }
  }
  await sql`update ${sql(table)} set status = 'confirmed', error = null, updated_at = now() where id = ${id}`;
}

/* ============================ RECONCILE ============================ */

let lastReconcile = 0;

/** Settle anything left in limbo by a timeout or crash. Safe to call often. */
export async function reconcile(force = false) {
  if (!force && Date.now() - lastReconcile < 20_000) return;
  lastReconcile = Date.now();
  const sql = await db();

  // payouts with a signature but no confirmation
  const sending = await sql<{ id: string; signature: string | null; last_valid_height: number | null }[]>`
    select id, signature, last_valid_height from payouts where status = 'sending' and updated_at < now() - interval '45 seconds' limit 20`;
  for (const p of sending) {
    if (!p.signature) {
      await sql`update payouts set status = 'failed', updated_at = now() where id = ${p.id} and status = 'sending' and signature is null`;
      continue;
    }
    const o = await signatureOutcome(p.signature, p.last_valid_height).catch(() => "pending" as const);
    if (o === "confirmed") await sql`update payouts set status = 'sent', error = null, updated_at = now() where id = ${p.id}`;
    else if (o === "failed" || o === "expired")
      await sql`update payouts set status = 'failed', signature = null, updated_at = now() where id = ${p.id} and status = 'sending'`;
  }

  // deposits that may have landed after the request gave up -> refund
  const limbo = await sql<{ id: string; user_id: string; table_id: string; amount: number; signature: string; last_valid_height: number | null }[]>`
    select id, user_id, table_id, amount, signature, last_valid_height from deposits
    where status in ('sent','unknown') and signature is not null and updated_at < now() - interval '3 minutes' limit 20`;
  for (const d of limbo) {
    const o = await signatureOutcome(d.signature, d.last_valid_height).catch(() => "pending" as const);
    if (o === "confirmed") {
      await sql.begin(async (tx) => {
        const [c] = await tx`update deposits set status = 'refunded', updated_at = now() where id = ${d.id} and status in ('sent','unknown') returning id`;
        if (!c) return;
        const [u] = await tx<{ wallet: string }[]>`select wallet from users where id = ${d.user_id}`;
        await tx`insert into payouts (user_id, wallet, amount, table_id, reason) values (${d.user_id}, ${u.wallet}, ${d.amount}, ${d.table_id}, 'refund')`;
      });
    } else if (o === "failed" || o === "expired") {
      await sql`update deposits set status = 'failed', updated_at = now() where id = ${d.id} and status in ('sent','unknown')`;
    }
  }

  // stuck withdrawals
  const ws = await sql<{ id: string; signature: string; last_valid_height: number | null }[]>`
    select id, signature, last_valid_height from withdrawals where status = 'sent' and updated_at < now() - interval '2 minutes' limit 20`;
  for (const w of ws) {
    const o = await signatureOutcome(w.signature, w.last_valid_height).catch(() => "pending" as const);
    if (o === "confirmed") await sql`update withdrawals set status = 'confirmed', updated_at = now() where id = ${w.id}`;
    else if (o === "failed" || o === "expired") await sql`update withdrawals set status = 'failed', updated_at = now() where id = ${w.id}`;
  }

  // tips whose confirmation the request didn't see
  const { reconcileTips } = await import("./social");
  await reconcileTips().catch((e) => console.error("reconcile tips", e));

  // stuck savings moves
  const es = await sql<{ id: string; signature: string; last_valid_height: number | null; kind: string; amount: number; user_id: string; wallet: string }[]>`
    select e.id, e.signature, e.last_valid_height, e.kind, e.amount, e.user_id, u.wallet
    from earn_txs e join users u on u.id = e.user_id where e.status = 'sent' and e.updated_at < now() - interval '2 minutes' limit 20`;
  for (const w of es) {
    const o = await signatureOutcome(w.signature, w.last_valid_height).catch(() => "pending" as const);
    if (o === "confirmed") {
      await sql`update earn_txs set status = 'confirmed', updated_at = now() where id = ${w.id}`;
      if (w.kind === "deposit") await recordEarnEntry(w.user_id, w.wallet, w.amount);
    } else if (o === "failed" || o === "expired") await sql`update earn_txs set status = 'failed', updated_at = now() where id = ${w.id}`;
  }

  await processPayouts();
}

/* =========================== TRANSPARENCY =========================== */

export async function reserves() {
  const sql = await db();
  const e = await escrow();
  const usdcTables = TABLES.filter((t) => !isFree(t)).map((t) => t.id);
  const tables = await sql<{ state: TableState }[]>`select state from poker_tables where id = any(${usdcTables})`;
  let inPlay = 0;
  for (const { state } of tables) {
    const betting = ["preflop", "flop", "turn", "river"].includes(state.phase);
    for (const x of state.seats) if (x && x.status !== "reserved") inPlay += x.stack + (betting ? x.contributed : 0);
  }
  const [{ owed }] = await sql<{ owed: number }[]>`select coalesce(sum(amount),0)::bigint as owed from payouts where status in ('pending','sending','failed')`;
  const [usdc, sol] = await Promise.all([usdcBalance(e.address.toBase58()), solBalance(e.address.toBase58())]);
  return { escrow: e.address.toBase58(), signer: e.kind, usdc, sol, inPlay, owed, liabilities: inPlay + Number(owed) };
}
