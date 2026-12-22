import { handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { EARN_AVAILABLE, loadReserve, netApy } from "@/lib/earn";
import { tableIds } from "@/lib/game";
import { onlineCount, seeVisitor } from "@/lib/online";

type Stats = { online: number; hands: number; biggestPot: number; paidOut: number; earnApy: number | null };
let cache: { at: number; v: Stats } | null = null;

/** Public all-time site stats for the top band. Cached for 20s per instance. */
export const GET = handle(async (req: Request) => {
  if (await seeVisitor(req)) cache = null; // so a new visitor sees themselves counted
  if (cache && Date.now() - cache.at < 20_000) return ok(cache.v);
  const sql = await db();
  const USDC_TABLES = await tableIds("usdc");
  const [online, [h], [{ paid }], apy] = await Promise.all([
    onlineCount(),
    sql<{ hands: number; biggest: number }[]>`
      select count(*)::int as hands, coalesce(max(pot) filter (where table_id = any(${USDC_TABLES})), 0)::bigint as biggest
      from hands`,
    sql<{ paid: number }[]>`
      select coalesce(sum(amount), 0)::bigint as paid from payouts where status = 'sent'`,
    EARN_AVAILABLE
      ? loadReserve(120_000)
          .then(netApy)
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  const v = { online, hands: h.hands, biggestPot: Number(h.biggest), paidOut: Number(paid), earnApy: apy };
  cache = { at: Date.now(), v };
  return ok(v);
});
