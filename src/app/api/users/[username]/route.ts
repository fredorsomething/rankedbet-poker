import { bad, handle, ok } from "@/lib/api";
import { isOwner } from "@/lib/auth";
import { db, type UserRow } from "@/lib/db";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/users/[username]">) => {
  const { username } = await ctx.params;
  const sql = await db();
  const [u] = await sql<UserRow[]>`select * from users where lower(username) = lower(${username})`;
  if (!u) throw bad("Player not found", 404);
  const [{ rank }] = await sql<{ rank: number }[]>`select count(*)::int + 1 as rank from users where username is not null and xp > ${u.xp}`;
  return ok({
    user: {
      username: u.username,
      avatar: u.avatar,
      xp: u.xp,
      badges: u.badges,
      handsPlayed: u.hands_played,
      handsWon: u.hands_won,
      netProfit: u.net_profit,
      biggestPot: u.biggest_pot,
      totalWagered: u.total_wagered,
      dailyStreak: u.daily_streak,
      joined: u.created_at,
      wallet: u.wallet,
      owner: isOwner(u.username),
      xpRank: rank,
      rep: u.rep,
      tipsReceived: u.tips_received,
      tipsSent: u.tips_sent,
    },
  });
});
