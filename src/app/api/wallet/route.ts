import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { TABLES } from "@/lib/config";
import { solBalance, usdcBalance } from "@/lib/solana";
import type { TableState } from "@/lib/poker/engine";

export const GET = handle(async (req: Request) => {
  const u = await requireUser(req);
  const sql = await db();
  const [usdc, sol] = u.wallet ? await Promise.all([usdcBalance(u.wallet), solBalance(u.wallet)]) : [0, 0];
  const tables = await sql<{ id: string; state: TableState }[]>`select id, state from poker_tables`;
  const atTables = tables
    .map(({ id, state }) => {
      const seat = state.seats.find((x) => x && x.userId === u.id && x.status !== "reserved");
      if (!seat) return null;
      const betting = ["preflop", "flop", "turn", "river"].includes(state.phase);
      return { tableId: id, name: TABLES.find((t) => t.id === id)?.name ?? id, stack: seat.stack, inPot: betting ? seat.contributed : 0 };
    })
    .filter(Boolean);
  const [payouts, deposits, withdrawals] = await Promise.all([
    sql`select id, amount, reason, status, signature, created_at from payouts where user_id = ${u.id} order by created_at desc limit 20`,
    sql`select id, table_id, amount, status, signature, created_at from deposits where user_id = ${u.id} and status <> 'created' order by created_at desc limit 20`,
    sql`select id, destination, amount, status, signature, created_at from withdrawals where user_id = ${u.id} and status <> 'created' order by created_at desc limit 20`,
  ]);
  return ok({ wallet: u.wallet, usdc, sol, atTables, payouts, deposits, withdrawals });
});
