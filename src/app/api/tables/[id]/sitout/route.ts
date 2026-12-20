import { bad, body, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { setSitout } from "@/lib/game";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/sitout">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  if (!userId) throw bad("Sign in required", 401);
  const b = await body<{ sitout: boolean }>(req);
  return ok({ view: await setSitout(userId, id, !!b.sitout) });
});
