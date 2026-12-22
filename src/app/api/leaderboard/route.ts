import { handle, ok } from "@/lib/api";
import { isOwner } from "@/lib/auth";
import { refreshUsdcBalances } from "@/lib/balances";
import { db } from "@/lib/db";
import { levelFromXp } from "@/lib/progression";

const ORDER = {
  won: "total_won",
  xp: "xp",
  profit: "net_profit",
  pot: "biggest_pot",
  wins: "hands_won",
  usdc: "usdc_balance",
  chips: "play_chips",
} as const;

export const GET = handle(async (req: Request) => {
  const by = (new URL(req.url).searchParams.get("by") || "won") as keyof typeof ORDER;
  const col = ORDER[by] ?? "total_won";
  if (by === "usdc") await refreshUsdcBalances();
  const sql = await db();
  const rows = await sql<
    {
      username: string;
      avatar: string;
      xp: number;
      net_profit: number;
      biggest_pot: number;
      hands_won: number;
      hands_played: number;
      badges: string[];
      total_won: number | null;
      usdc_balance: number | null;
      play_chips: number;
    }[]
  >`
    select username, avatar, xp, net_profit, biggest_pot, hands_won, hands_played, badges, total_won, usdc_balance, play_chips
    from users where username is not null ${by === "usdc" ? sql`and usdc_balance > 0 and not hide_balance` : by === "chips" ? sql`and play_chips > 0` : sql``} order by ${sql(col)} desc nulls last, seq asc limit 50`;
  return ok({
    by,
    rows: rows.map((r) => ({
      username: r.username,
      avatar: r.avatar,
      level: levelFromXp(r.xp),
      xp: r.xp,
      netProfit: r.net_profit,
      totalWon: Number(r.total_won ?? 0),
      // balances only go out on their own boards
      usdc: by === "usdc" ? Number(r.usdc_balance ?? 0) : undefined,
      chips: by === "chips" ? Number(r.play_chips) : undefined,
      biggestPot: r.biggest_pot,
      handsWon: r.hands_won,
      handsPlayed: r.hands_played,
      badges: r.badges,
      owner: isOwner(r.username),
    })),
  });
});
