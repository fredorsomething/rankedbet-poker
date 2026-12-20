import { bad, body, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { playerAction } from "@/lib/game";
import type { Action } from "@/lib/poker/engine";

const ACTIONS: Action[] = ["fold", "check", "call", "raise", "allin"];

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/action">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  if (!userId) throw bad("Sign in required", 401);
  const b = await body<{ action: Action; amount?: number }>(req);
  if (!ACTIONS.includes(b.action)) throw bad("Invalid action");
  return ok({ view: await playerAction(userId, id, b.action, Math.round(Number(b.amount || 0))) });
});
