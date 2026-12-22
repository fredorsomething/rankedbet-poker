import { bad, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { tableIds, tableNames } from "@/lib/game";

const MAX_SERIES = 1000;
const RECENT = 30;

type Row = {
  id: number;
  table_id: string;
  hand_no: number;
  seed_hash: string;
  board: string[];
  pot: number;
  created_at: string;
  players: number;
  contributed: number;
  won: number;
  hand_name: string | null;
  hole: string[] | null;
  shown: boolean | null;
  folded: boolean | null;
};

/** Public hand history for a player: P&L series, recent hands, and aggregate stats. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/users/[username]/hands">) => {
  const { username } = await ctx.params;
  const sql = await db();
  const [u] = await sql<{ id: string }[]>`select id from users where lower(username) = lower(${username})`;
  if (!u) throw bad("Player not found", 404);
  const match = JSON.stringify([{ userId: u.id }]);
  // Your own cards are always yours to see; other people's only if they were shown at showdown.
  const self = (await authUserId(req)) === u.id;
  // USDC and free-chip hands are never mixed: ?mode=free shows the free tables
  const free = new URL(req.url).searchParams.get("mode") === "free";
  const ids = await tableIds(free ? "chips" : "usdc");

  const rows = await sql<Row[]>`
    select h.id, h.table_id, h.hand_no, h.seed_hash, h.board, h.pot, h.created_at,
      jsonb_array_length(h.players)::int as players,
      (p->>'contributed')::bigint as contributed,
      (p->>'won')::bigint as won,
      p->>'handName' as hand_name,
      p->'hole' as hole, (p->>'shown')::boolean as shown, (p->>'folded')::boolean as folded
    from hands h, jsonb_array_elements(h.players) p
    where h.players @> ${match}::text::jsonb and p->>'userId' = ${u.id} and h.table_id = any(${ids})
    order by h.id desc limit ${MAX_SERIES}`;

  const [agg] = await sql<{ n: number; avg_pot: number; best_win: number; worst_loss: number; net: number }[]>`
    select count(*)::int as n,
      coalesce(avg(h.pot), 0)::float8 as avg_pot,
      coalesce(max((p->>'won')::bigint - (p->>'contributed')::bigint), 0)::bigint as best_win,
      coalesce(min((p->>'won')::bigint - (p->>'contributed')::bigint), 0)::bigint as worst_loss,
      coalesce(sum((p->>'won')::bigint - (p->>'contributed')::bigint), 0)::bigint as net
    from hands h, jsonb_array_elements(h.players) p
    where h.players @> ${match}::text::jsonb and p->>'userId' = ${u.id} and h.table_id = any(${ids})`;

  const names = await tableNames([...new Set(rows.map((r) => r.table_id))]);
  const tableName = (id: string) => names.get(id) ?? id;
  const asc = [...rows].reverse();
  // Start the line where this window begins, so its last point is the player's all-time hand P&L.
  let cum = agg.net - asc.reduce((s, r) => s + (r.won - r.contributed), 0);
  const series = asc.map((r) => {
    cum += r.won - r.contributed;
    return { t: r.created_at, net: r.won - r.contributed, cum };
  });

  return ok({
    currency: free ? "chips" : "usdc",
    stats: {
      hands: agg.n,
      avgPot: Math.round(agg.avg_pot),
      bestWin: Math.max(0, agg.best_win),
      worstLoss: Math.min(0, agg.worst_loss),
      net: agg.net,
    },
    series,
    hands: rows.slice(0, RECENT).map((r) => ({
      id: r.id,
      table: r.table_id,
      tableName: tableName(r.table_id),
      handNo: r.hand_no,
      seedHash: r.seed_hash,
      board: r.board,
      pot: r.pot,
      players: r.players,
      net: r.won - r.contributed,
      won: r.won > 0,
      handName: r.hand_name,
      hole: r.hole && (self || r.shown) ? r.hole : null,
      shown: !!r.shown,
      folded: !!r.folded,
      at: r.created_at,
    })),
  });
});
