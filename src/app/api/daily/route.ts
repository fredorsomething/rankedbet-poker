import { bad, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dailyRewardXp } from "@/lib/progression";

export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const sql = await db();
  const result = await sql.begin(async (tx) => {
    const [row] = await tx<{ daily_streak: number; claimed_today: boolean; claimed_yesterday: boolean }[]>`
      select daily_streak,
        coalesce(last_daily = (now() at time zone 'utc')::date, false) as claimed_today,
        coalesce(last_daily = (now() at time zone 'utc')::date - 1, false) as claimed_yesterday
      from users where id = ${u.id} for update`;
    if (row.claimed_today) throw bad("Already claimed today. Come back tomorrow!");
    const streak = row.claimed_yesterday ? row.daily_streak + 1 : 1;
    const xp = dailyRewardXp(streak);
    await tx`update users set daily_streak = ${streak}, last_daily = (now() at time zone 'utc')::date, xp = xp + ${xp},
      badges = case when ${streak} >= 7 and not ('streak7' = any(badges)) then badges || '{streak7}'::text[] else badges end
      where id = ${u.id}`;
    return { streak, xp };
  });
  return ok(result);
});
