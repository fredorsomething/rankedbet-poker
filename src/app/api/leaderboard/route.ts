import { handle, ok } from "@/lib/api";
import { isOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { levelFromXp } from "@/lib/progression";

const ORDER = {
  xp: "xp",
  profit: "net_profit",
  pot: "biggest_pot",
  wins: "hands_won",
} as const;

export const GET = handle(async (req: Request) => {
  const by = (new URL(req.url).searchParams.get("by") || "xp") as keyof typeof ORDER;
  const col = ORDER[by] ?? "xp";
  const sql = await db();
  const rows = await sql<{ username: string; avatar: string; xp: number; net_profit: number; biggest_pot: number; hands_won: number; hands_played: number; badges: string[] }[]>`
    select username, avatar, xp, net_profit, biggest_pot, hands_won, hands_played, badges
    from users where username is not null order by ${sql(col)} desc, seq asc limit 50`;
  return ok({
    by,
    rows: rows.map((r) => ({
      username: r.username,
      avatar: r.avatar,
      level: levelFromXp(r.xp),
      xp: r.xp,
      netProfit: r.net_profit,
      biggestPot: r.biggest_pot,
      handsWon: r.hands_won,
      handsPlayed: r.hands_played,
      badges: r.badges,
      owner: isOwner(r.username),
    })),
  });
});
