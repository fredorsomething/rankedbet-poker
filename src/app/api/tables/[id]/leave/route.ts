import { bad, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { leaveTable } from "@/lib/game";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/leave">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  if (!userId) throw bad("Sign in required", 401);
  return ok(await leaveTable(userId, id));
});
