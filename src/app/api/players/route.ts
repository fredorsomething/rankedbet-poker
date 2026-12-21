import { handle, ok } from "@/lib/api";
import { isOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { levelFromXp } from "@/lib/progression";

type Row = {
  username: string;
  avatar: string;
  xp: number;
  net_profit: number;
  hands_played: number;
  badges: string[];
  rep: number;
  created_at: string;
};

const PAGE = 60;

const out = (r: Row) => ({
  username: r.username,
  avatar: r.avatar,
  level: levelFromXp(r.xp),
  netProfit: r.net_profit,
  handsPlayed: r.hands_played,
  badges: r.badges,
  rep: r.rep,
  joined: r.created_at,
  owner: isOwner(r.username),
});

/**
 * Player directory. `?top=pnl` gives the P&L leaderboard (USDC tables only; free chips never count).
 * Otherwise an A–Z list, filtered by `letter` (a–z, or # for names starting with a digit or _) or
 * by a `q` search, paged with `after` (the last username of the previous page).
 */
export const GET = handle(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const sql = await db();

  if (sp.get("top") === "pnl") {
    const rows = await sql<Row[]>`
      select username, avatar, xp, net_profit, hands_played, badges, rep, created_at
      from users where username is not null and hands_played > 0
      order by net_profit desc, seq asc limit 25`;
    return ok({ rows: rows.map(out) });
  }

  const q = (sp.get("q") || "").trim().slice(0, 32);
  const letter = (sp.get("letter") || "").toLowerCase().slice(0, 1);
  const after = (sp.get("after") || "").toLowerCase().slice(0, 32);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

  const where = sql`username is not null
    ${q ? sql`and username ilike ${like}` : sql``}
    ${letter === "#" ? sql`and username ~ '^[0-9_]'` : /^[a-z]$/.test(letter) ? sql`and lower(username) like ${`${letter}%`}` : sql``}`;

  const [rows, [{ total }]] = await Promise.all([
    sql<Row[]>`
      select username, avatar, xp, net_profit, hands_played, badges, rep, created_at
      from users where ${where} ${after ? sql`and lower(username) collate "C" > ${after}` : sql``}
      order by lower(username) collate "C" asc limit ${PAGE + 1}`,
    sql<{ total: number }[]>`select count(*)::int as total from users where ${where}`,
  ]);
  const more = rows.length > PAGE;
  return ok({ rows: rows.slice(0, PAGE).map(out), total, more });
});
