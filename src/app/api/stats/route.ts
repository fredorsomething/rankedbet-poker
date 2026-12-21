import { handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { EARN_AVAILABLE, loadReserve, supplyApy } from "@/lib/earn";
import { TABLES, isFree } from "@/lib/config";

const USDC_TABLES = TABLES.filter((t) => !isFree(t)).map((t) => t.id);

type Stats = { online: number; hands24h: number; biggestPot24h: number; paidOut24h: number; earnApy: number | null };
let cache: { at: number; v: Stats } | null = null;

/** Public 24h site stats for the top band. Cached for 20s per instance. */
export const GET = handle(async () => {
  if (cache && Date.now() - cache.at < 20_000) return ok(cache.v);
  const sql = await db();
  const [[{ online }], [h], [{ paid }], apy] = await Promise.all([
    sql<{ online: number }[]>`select count(*)::int as online from users where last_seen > now() - interval '3 minutes'`,
    sql<{ hands: number; biggest: number }[]>`
      select count(*)::int as hands, coalesce(max(pot) filter (where table_id = any(${USDC_TABLES})), 0)::bigint as biggest
      from hands where created_at > now() - interval '24 hours'`,
    sql<{ paid: number }[]>`
      select coalesce(sum(amount), 0)::bigint as paid from payouts where status = 'sent' and created_at > now() - interval '24 hours'`,
    EARN_AVAILABLE ? loadReserve(120_000).then(supplyApy).catch(() => null) : Promise.resolve(null),
  ]);
  const v = { online, hands24h: h.hands, biggestPot24h: Number(h.biggest), paidOut24h: Number(paid), earnApy: apy };
  cache = { at: Date.now(), v };
  return ok(v);
});
