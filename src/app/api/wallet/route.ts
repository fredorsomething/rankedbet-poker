import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { TABLES, isFree } from "@/lib/config";
import { solBalance, usdcBalance } from "@/lib/solana";
import { EARN_AVAILABLE, EARN_FEE_BPS, earnPosition, loadReserve, netApy } from "@/lib/earn";
import type { TableState } from "@/lib/poker/engine";

export const GET = handle(async (req: Request) => {
  const u = await requireUser(req);
  const sql = await db();
  const [usdc, sol] = u.wallet ? await Promise.all([usdcBalance(u.wallet), solBalance(u.wallet)]) : [0, 0];
  const earn = { available: EARN_AVAILABLE, on: !!u.earn_on, value: 0, apy: 0, feePct: EARN_FEE_BPS / 100 };
  if (EARN_AVAILABLE) {
    try {
      const [pos, r] = await Promise.all([u.wallet ? earnPosition(u.wallet) : { value: 0 }, loadReserve(60_000)]);
      earn.value = pos.value;
      earn.apy = netApy(r);
    } catch (e) {
      console.error("earn position", e);
    }
  }
  // USDC tables only: free chips are not money and never show in the wallet
  const usdcTables = TABLES.filter((t) => !isFree(t)).map((t) => t.id);
  const tables = await sql<{ id: string; state: TableState }[]>`select id, state from poker_tables where id = any(${usdcTables})`;
  const atTables = tables
    .map(({ id, state }) => {
      const seat = state.seats.find((x) => x && x.userId === u.id && x.status !== "reserved");
      if (!seat) return null;
      const betting = ["preflop", "flop", "turn", "river"].includes(state.phase);
      return { tableId: id, name: TABLES.find((t) => t.id === id)?.name ?? id, stack: seat.stack, inPot: betting ? seat.contributed : 0 };
    })
    .filter(Boolean);
  const [payouts, deposits, withdrawals, earnTxs] = await Promise.all([
    sql`select id, amount, reason, status, signature, created_at from payouts where user_id = ${u.id} order by created_at desc limit 20`,
    sql`select id, table_id, amount, status, signature, created_at from deposits where user_id = ${u.id} and status <> 'created' order by created_at desc limit 20`,
    sql`select id, destination, amount, status, signature, created_at from withdrawals where user_id = ${u.id} and status <> 'created' order by created_at desc limit 20`,
    sql`select id, kind, amount, status, signature, created_at from earn_txs where user_id = ${u.id} and status not in ('created','failed') order by created_at desc limit 20`,
  ]);
  return ok({ wallet: u.wallet, usdc, sol, earn, atTables, payouts, deposits, withdrawals, earnTxs });
});
