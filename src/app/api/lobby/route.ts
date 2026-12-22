import { defer, handle, ok } from "@/lib/api";
import { lobby, tickDueTables } from "@/lib/game";
import { reconcile } from "@/lib/payments";

export const GET = handle(async () => {
  await tickDueTables();
  defer(() => reconcile());
  return ok({ tables: await lobby() });
});
