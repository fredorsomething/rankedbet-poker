import "server-only";
import { db } from "./db";
import { manyBalances } from "./earn";
import { tableIds } from "./game";
import type { TableState } from "./poker/engine";

const STALE = "2 minutes";
const BATCH = 300; // at most 6 RPC calls a refresh
let running: Promise<void> | null = null;

/**
 * Refresh stored USDC balances (wallet + savings + stacks at cash tables) that are over two minutes
 * old, most out of date first. Only runs when someone opens the USDC balance leaderboard.
 */
export function refreshUsdcBalances(): Promise<void> {
  running ??= refresh()
    .catch((e) => console.error("balance refresh", e))
    .finally(() => (running = null));
  return running;
}

async function refresh() {
  const sql = await db();
  const users = await sql<{ id: string; wallet: string }[]>`
    select id, wallet from users
    where username is not null and wallet is not null and not hide_balance and (usdc_balance_at is null or usdc_balance_at < now() - ${STALE}::text::interval)
    order by usdc_balance_at asc nulls first limit ${BATCH}`;
  if (!users.length) return;
  const held = await manyBalances(users.map((u) => u.wallet));
  const tables = await sql<{ state: TableState }[]>`select state from poker_tables where id = any(${await tableIds("usdc")})`;
  const seated = new Map<string, number>();
  for (const { state } of tables) {
    const live = ["preflop", "flop", "turn", "river"].includes(state.phase);
    for (const x of state.seats) if (x && x.status !== "reserved") seated.set(x.userId, (seated.get(x.userId) ?? 0) + x.stack + (live ? x.contributed : 0));
  }
  const ids = users.map((u) => u.id);
  const totals = users.map((u) => String((held.get(u.wallet) ?? 0) + (seated.get(u.id) ?? 0)));
  await sql`
    update users u set usdc_balance = v.amount::bigint, usdc_balance_at = now()
    from unnest(${ids}::text[], ${totals}::text[]) as v(id, amount) where u.id = v.id`;
}
