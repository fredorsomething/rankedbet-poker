import { handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { TABLES, type TableDef } from "@/lib/config";
import { db } from "@/lib/db";
import { shuffleFor, type TableState } from "@/lib/poker/engine";

const BETTING = ["preflop", "flop", "turn", "river"];

/** The tables you're seated at, for the rejoin dock and the multi-table view. Empty when signed out. */
export const GET = handle(async (req: Request) => {
  const uid = await authUserId(req);
  if (!uid) return ok({ tables: [] });
  const sql = await db();
  const rows = await sql<{ id: string; state: TableState; def: TableDef | null }[]>`
    select id, state, def from poker_tables where state->'seats' @> ${JSON.stringify([{ userId: uid }])}::text::jsonb`;
  const tables = rows
    .map(({ id, state, def: rowDef }) => {
      const def = TABLES.find((t) => t.id === id) ?? rowDef;
      const i = state.seats.findIndex((x) => x && x.userId === uid);
      const seat = state.seats[i];
      if (!def || !seat) return null;
      const betting = BETTING.includes(state.phase);
      return {
        id,
        name: def.name,
        currency: def.currency,
        status: seat.status,
        stack: seat.stack + (betting ? seat.contributed : 0),
        myTurn: betting && state.toAct === i,
        deadline: betting && state.toAct === i ? state.deadline : null,
        inHand: betting && seat.inHand && !seat.folded,
        def,
        fair: shuffleFor(state, uid),
      };
    })
    .filter(Boolean);
  return ok({ tables });
});
