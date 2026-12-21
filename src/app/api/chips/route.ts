import { bad, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { DAILY_CHIPS } from "@/lib/config";
import { db } from "@/lib/db";

/** Claim the daily free chips: +1,000 once per UTC day, for the free tables. */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const sql = await db();
  const [r] = await sql<{ play_chips: number }[]>`
    update users set play_chips = play_chips + ${DAILY_CHIPS}, last_free_chips = (now() at time zone 'utc')::date
    where id = ${u.id} and (last_free_chips is null or last_free_chips < (now() at time zone 'utc')::date)
    returning play_chips`;
  if (!r) throw bad("You've already claimed today's free chips. More at midnight UTC!");
  return ok({ chips: r.play_chips, claimed: DAILY_CHIPS });
});
