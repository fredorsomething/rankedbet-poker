import { handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { getDef } from "@/lib/game";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/tables/[id]/hands">) => {
  const { id } = await ctx.params;
  await getDef(id);
  const sql = await db();
  const hands = await sql`
    select h.hand_no, h.seed, h.seed_hash, h.board, h.pot, h.created_at,
      (select json_agg(json_build_object('username', coalesce(u.username, p->>'username'), 'won', (p->>'won')::bigint, 'hand', p->>'handName'))
         from jsonb_array_elements(h.players) p left join users u on u.id = p->>'userId' where (p->>'won')::bigint > 0) as winners
    from hands h where h.table_id = ${id} order by h.id desc limit 25`;
  return ok({ hands });
});
