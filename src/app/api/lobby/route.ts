import { defer, handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { lobby, tickDueTables } from "@/lib/game";
import { onlineCount } from "@/lib/online";
import { reconcile } from "@/lib/payments";

export const GET = handle(async () => {
  await tickDueTables();
  defer(() => reconcile());
  const sql = await db();
  const [tables, online, [{ hands }]] = await Promise.all([
    lobby(),
    onlineCount(),
    sql<{ hands: number }[]>`select count(*)::int as hands from hands where created_at > now() - interval '24 hours'`,
  ]);
  return ok({ tables, online, hands24h: hands });
});
