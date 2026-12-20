import { bad, handle, ok } from "@/lib/api";
import { tickDueTables } from "@/lib/game";
import { reconcile } from "@/lib/payments";

export const GET = handle(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw bad("Unauthorized", 401);
  await tickDueTables();
  await reconcile(true);
  return ok({ ok: true });
});
