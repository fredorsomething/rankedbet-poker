import { body, bad, handle, ok } from "@/lib/api";
import { isOwner, requireUser } from "@/lib/auth";
import { db, type UserRow } from "@/lib/db";
import { AVATARS } from "@/lib/progression";

function publicMe(u: UserRow) {
  return {
    id: u.id,
    username: u.username,
    avatar: u.avatar,
    wallet: u.wallet,
    xp: u.xp,
    badges: u.badges,
    handsPlayed: u.hands_played,
    handsWon: u.hands_won,
    netProfit: u.net_profit,
    biggestPot: u.biggest_pot,
    dailyStreak: u.daily_streak,
    lastDaily: u.last_daily,
    playChips: u.play_chips,
    chipsClaimable: !u.last_free_chips || new Date(u.last_free_chips).toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10),
    hideBalance: u.hide_balance,
    owner: isOwner(u.username),
  };
}

export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const sql = await db();
  await sql`update users set last_seen = now() where id = ${u.id}`;
  return ok({ me: publicMe(u) });
});

export const PATCH = handle(async (req: Request) => {
  const u = await requireUser(req);
  const b = await body<{ username?: string; avatar?: string; hideBalance?: boolean }>(req);
  const sql = await db();
  let row = u;
  if (b.username !== undefined) {
    const name = String(b.username).trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw bad("Username must be 3-16 letters, numbers or _");
    if (u.username && u.username !== name) throw bad("Username can't be changed once set");
    const [taken] = await sql`select 1 from users where lower(username) = lower(${name}) and id <> ${u.id}`;
    if (taken) throw bad("That username is taken");
    [row] = await sql<UserRow[]>`update users set username = ${name} where id = ${u.id} returning *`;
  }
  if (b.avatar !== undefined) {
    if (!AVATARS.includes(b.avatar)) throw bad("Unknown avatar");
    [row] = await sql<UserRow[]>`update users set avatar = ${b.avatar} where id = ${u.id} returning *`;
  }
  if (b.hideBalance !== undefined) {
    if (typeof b.hideBalance !== "boolean") throw bad("hideBalance must be true or false");
    // the stored figure goes too; it's looked up again if they switch back
    [row] = await sql<UserRow[]>`
      update users set hide_balance = ${b.hideBalance}, usdc_balance = null, usdc_balance_at = null where id = ${u.id} returning *`;
  }
  return ok({ me: publicMe(row) });
});
