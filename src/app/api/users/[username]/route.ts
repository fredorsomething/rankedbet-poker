import { bad, handle, ok } from "@/lib/api";
import { authUserId, isOwner } from "@/lib/auth";
import { db, type UserRow } from "@/lib/db";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/users/[username]">) => {
  const { username } = await ctx.params;
  const sql = await db();
  const [u] = await sql<UserRow[]>`select * from users where lower(username) = lower(${username})`;
  if (!u) throw bad("Player not found", 404);
  const uid = await authUserId(req);
  const [vote] = uid ? await sql<{ value: number }[]>`select value from rep_votes where from_id = ${uid} and to_id = ${u.id}` : [];
  const [{ up, down }] = await sql<{ up: number; down: number }[]>`
    select count(*) filter (where value > 0)::int as up, count(*) filter (where value < 0)::int as down from rep_votes where to_id = ${u.id}`;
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
      repUp: up,
      repDown: down,
      myVote: vote?.value ?? 0,
      tipsReceived: u.tips_received,
      tipsSent: u.tips_sent,
    },
  });
});
