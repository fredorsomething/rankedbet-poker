import { body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { setRep } from "@/lib/social";

/** Rate a player: { to: username, value: 1 | -1 | 0 } (0 takes your rating back). */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ to: string; value: number }>(req);
  return ok(await setRep(u, String(b.to || ""), Number(b.value)));
});
