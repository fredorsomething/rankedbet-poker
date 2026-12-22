import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { tableIds, tableNames } from "@/lib/game";
import { EARN_AVAILABLE, loadReserve, netApy, walletBalances } from "@/lib/earn";
import type { TableState } from "@/lib/poker/engine";

export const GET = handle(async (req: Request) => {
  const u = await requireUser(req);
  const sql = await db();
  const bal = u.wallet ? await walletBalances(u.wallet) : { usdc: 0, sol: 0, earn: 0 };
  const { usdc, sol } = bal;
  const earn = { available: EARN_AVAILABLE, on: !!u.earn_on, value: 0, apy: 0 };
  if (EARN_AVAILABLE) {
    try {
      const r = await loadReserve(60_000);
      earn.value = bal.earn;
      earn.apy = netApy(r);
    } catch (e) {
      console.error("earn position", e);
    }
  }
  // USDC tables only: free chips are not money and never show in the wallet
  const usdcTables = await tableIds("usdc");
  const tables = await sql<{ id: string; state: TableState }[]>`select id, state from poker_tables where id = any(${usdcTables})`;
  const names = await tableNames(tables.map((t) => t.id));
  const atTables = tables
    .map(({ id, state }) => {
      const seat = state.seats.find((x) => x && x.userId === u.id && x.status !== "reserved");
      if (!seat) return null;
      const betting = ["preflop", "flop", "turn", "river"].includes(state.phase);
      return { tableId: id, name: names.get(id) ?? id, stack: seat.stack, inPot: betting ? seat.contributed : 0 };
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
