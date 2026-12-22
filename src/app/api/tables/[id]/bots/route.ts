import { bad, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { addBot, removeBot } from "@/lib/game";
import { BOT_LEVELS, type BotLevel } from "@/lib/poker/botIds";

/** Call a bot to an empty seat: { seat, level: "noob" | "pro" | "hacker" }. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/bots">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  if (!userId) throw bad("Sign in required", 401);
  const { seat, level } = (await req.json().catch(() => ({}))) as { seat?: number; level?: string };
  if (!BOT_LEVELS.includes(level as BotLevel)) throw bad("Pick noob, pro or hacker");
  return ok({ view: await addBot(userId, id, Number(seat), level as BotLevel) });
});

/** Send a bot away: { seat }. */
export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/bots">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  if (!userId) throw bad("Sign in required", 401);
  const { seat } = (await req.json().catch(() => ({}))) as { seat?: number };
  return ok({ view: await removeBot(userId, id, Number(seat)) });
});
