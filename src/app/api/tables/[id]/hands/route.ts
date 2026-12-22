import { handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { authUserId } from "@/lib/auth";
import { getDef, handProof } from "@/lib/game";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/hands">) => {
  const { id } = await ctx.params;
  await getDef(id);
  // ?hand=N: the proof for one hand. Seeds are never sent: they would give away folded cards.
  const hand = new URL(req.url).searchParams.get("hand");
  if (hand) return ok({ proof: await handProof(id, Number(hand) || 0, await authUserId(req)) });
  const sql = await db();
  const hands = await sql`
    select h.hand_no, h.seed_hash, h.fair is not null as checkable, h.board, h.pot, h.created_at,
      (select json_agg(json_build_object('username', coalesce(u.username, p->>'username'), 'won', (p->>'won')::bigint, 'hand', p->>'handName'))
         from jsonb_array_elements(h.players) p left join users u on u.id = p->>'userId' where (p->>'won')::bigint > 0) as winners
    from hands h where h.table_id = ${id} order by h.id desc limit 25`;
  return ok({ hands });
});
