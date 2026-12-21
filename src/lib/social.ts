import "server-only";
import { bad } from "./api";
import { db, type UserRow } from "./db";
import { spendable } from "./earn";
import { broadcastAndConfirm, buildUserTransfer, cosignAndSend, escrow, signatureOutcome, solBalance } from "./solana";

type Profile = UserRow & { username: string; wallet: string };

export const TIP_MIN = 100_000; // $0.10
export const TIP_MAX = 1_000_000_000; // $1,000
const TIPS_PER_HOUR = 20;
const REPS_PER_DAY = 10;

async function findPlayer(username: string) {
  const sql = await db();
  const name = String(username || "")
    .replace(/^@/, "")
    .trim();
  if (!name) throw bad("Who do you want to send it to?");
  const [t] = await sql<UserRow[]>`select * from users where lower(username) = lower(${name})`;
  if (!t || !t.username) throw bad(`No player called ${name}`, 404);
  return t as UserRow & { username: string };
}

/* ================================ TIPS ================================ */

/** Build a tip: USDC from the tipper's wallet straight to the recipient's wallet (fee paid by the house). */
export async function prepareTip(u: Profile, toUsername: string, amount: number) {
  if (!Number.isInteger(amount) || amount < TIP_MIN) throw bad("Minimum tip is $0.10");
  if (amount > TIP_MAX) throw bad("Maximum tip is $1,000");
  const to = await findPlayer(toUsername);
  if (to.id === u.id) throw bad("You can't tip yourself");
  if (!to.wallet) throw bad(`${to.username} doesn't have a wallet yet`);
  const sql = await db();
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from tips where from_id = ${u.id} and status <> 'created' and created_at > now() - interval '1 hour'`;
  if (n >= TIPS_PER_HOUR) throw bad("Tip limit reached. Try again in a bit.");
  const bal = await spendable(u.wallet);
  if (bal.total < amount) throw bad(`Not enough USDC (you have $${(bal.total / 1e6).toFixed(2)}).`);
  const e = await escrow();
  if ((await solBalance(e.address.toBase58())) < 5_000_000) throw bad("The house fee wallet is low on SOL. Please try again shortly.");
  const t = await buildUserTransfer(u.wallet, to.wallet, amount);
  const [row] = await sql<{ id: string }[]>`
    insert into tips (from_id, to_id, to_wallet, amount, message, last_valid_height)
    values (${u.id}, ${to.id}, ${to.wallet}, ${amount}, ${t.message}, ${t.lastValidBlockHeight}) returning id`;
  return { tipId: row.id, transaction: t.transaction, to: to.username, amount };
}

/** Mark a landed tip confirmed, update stats and announce it in chat (exactly once). */
async function settleTip(tipId: string) {
  const sql = await db();
  await sql.begin(async (tx) => {
    const [t] = await tx<{ from_id: string; to_id: string; amount: number }[]>`
      update tips set status = 'confirmed', error = null, updated_at = now()
      where id = ${tipId} and status in ('sent', 'unknown') returning from_id, to_id, amount`;
    if (!t) return;
    await tx`update users set tips_sent = tips_sent + ${t.amount} where id = ${t.from_id}`;
    const [to] = await tx<{ username: string }[]>`update users set tips_received = tips_received + ${t.amount} where id = ${t.to_id} returning username`;
    await tx`insert into chat (user_id, body, kind, meta)
      values (${t.from_id}, ${`tipped ${to.username} $${(t.amount / 1e6).toFixed(2)}`}, 'tip', ${tx.json({ to: to.username, amount: t.amount })})`;
  });
}

export async function completeTip(u: Profile, tipId: string, signedTx: string) {
  const sql = await db();
  const [t] = await sql<{ id: string; message: string; last_valid_height: number }[]>`
    update tips set status = 'submitting', updated_at = now()
    where id = ${tipId} and from_id = ${u.id} and status = 'created' and created_at > now() - interval '2 minutes' returning id, message, last_valid_height`;
  if (!t) throw bad("Tip not found or expired. Please try again.");
  let sent: Awaited<ReturnType<typeof cosignAndSend>>;
  try {
    sent = await cosignAndSend(signedTx, t.message, u.wallet, t.last_valid_height);
  } catch (err) {
    await sql`update tips set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${t.id}`;
    throw bad((err as Error).message);
  }
  await sql`update tips set status = 'sent', signature = ${sent.signature}, last_valid_height = ${sent.lastValidBlockHeight}, updated_at = now() where id = ${t.id}`;
  try {
    await broadcastAndConfirm(sent);
  } catch (err) {
    const o = await signatureOutcome(sent.signature, sent.lastValidBlockHeight).catch(() => "pending" as const);
    if (o === "failed" || o === "expired") {
      await sql`update tips set status = 'failed', error = ${(err as Error).message}, updated_at = now() where id = ${t.id}`;
      throw bad(`Tip failed: ${(err as Error).message}`);
    }
    if (o !== "confirmed") {
      await sql`update tips set status = 'unknown', updated_at = now() where id = ${t.id} and status = 'sent'`;
      return { signature: sent.signature, pending: true };
    }
  }
  await settleTip(t.id);
  return { signature: sent.signature, pending: false };
}

/** Settle tips whose confirmation the request didn't see. Called from reconcile(). */
export async function reconcileTips() {
  const sql = await db();
  const rows = await sql<{ id: string; signature: string; last_valid_height: number | null }[]>`
    select id, signature, last_valid_height from tips
    where status in ('sent', 'unknown') and signature is not null and updated_at < now() - interval '1 minute' limit 20`;
  for (const t of rows) {
    const o = await signatureOutcome(t.signature, t.last_valid_height).catch(() => "pending" as const);
    if (o === "confirmed") await settleTip(t.id);
    else if (o === "failed" || o === "expired")
      await sql`update tips set status = 'failed', updated_at = now() where id = ${t.id} and status in ('sent','unknown')`;
  }
}

/* ================================= REP ================================= */

export async function giveRep(u: Profile, toUsername: string) {
  const to = await findPlayer(toUsername);
  if (to.id === u.id) throw bad("You can't rep yourself");
  const sql = await db();
  return sql.begin(async (tx) => {
    // serialize a giver's reps so the limits can't be raced
    await tx`select id from users where id = ${u.id} for update`;
    const [again] = await tx`select 1 from reps where from_id = ${u.id} and to_id = ${to.id} and created_at > now() - interval '24 hours'`;
    if (again) throw bad(`You already repped ${to.username} today`);
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from reps where from_id = ${u.id} and created_at > now() - interval '24 hours'`;
    if (n >= REPS_PER_DAY) throw bad(`You can give ${REPS_PER_DAY} rep a day. Come back tomorrow.`);
    await tx`insert into reps (from_id, to_id) values (${u.id}, ${to.id})`;
    const [r] = await tx<{ rep: number }[]>`update users set rep = rep + 1 where id = ${to.id} returning rep`;
    await tx`insert into chat (user_id, body, kind, meta)
      values (${u.id}, ${`gave +1 rep to ${to.username}`}, 'rep', ${tx.json({ to: to.username, rep: r.rep })})`;
    return { to: to.username, rep: r.rep };
  });
}
