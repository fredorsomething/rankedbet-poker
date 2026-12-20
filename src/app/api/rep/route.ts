import { body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { giveRep } from "@/lib/social";

/** Give +1 rep: { to: username } */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ to: string }>(req);
  return ok(await giveRep(u, String(b.to || "")));
});
