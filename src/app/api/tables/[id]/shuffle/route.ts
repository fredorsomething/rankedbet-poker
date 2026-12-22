import { bad, body, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { mixShuffle } from "@/lib/game";

const HEX64 = /^[0-9a-f]{64}$/;

/** Take part in the shuffle: { hand, seed } opens your sealed number, { nextHash } seals the next one. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/shuffle">) => {
  const { id } = await ctx.params;
  const userId = await authUserId(req);
  if (!userId) throw bad("Sign in required", 401);
  const { hand, seed, nextHash } = await body<{ hand?: number; seed?: string; nextHash?: string }>(req);
  for (const x of [seed, nextHash]) if (x !== undefined && (typeof x !== "string" || !HEX64.test(x))) throw bad("Expected 64 hex characters");
  return ok({ view: await mixShuffle(userId, id, { hand, seed, nextHash }) });
});
