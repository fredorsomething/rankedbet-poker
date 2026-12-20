import { handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { readTable } from "@/lib/game";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  return ok(await readTable(id, userId));
});
