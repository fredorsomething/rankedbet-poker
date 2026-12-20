import { body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { completeBuyIn, prepareBuyIn } from "@/lib/payments";

/** Step 1: reserve a seat and get an unsigned USDC transfer (house pays the fee). */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/tables/[id]/buyin">) => {
  const { id } = await ctx.params;
  const u = requireProfile(await requireUser(req));
  const b = await body<{ seat: number; amount: number }>(req);
  return ok(await prepareBuyIn(u, id, Number(b.seat), Math.round(Number(b.amount))));
});

/** Step 2: submit the wallet-signed transfer; we co-sign, broadcast and seat you. */
export const PUT = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ depositId: string; signedTransaction: string }>(req);
  return ok(await completeBuyIn(u, String(b.depositId), String(b.signedTransaction)));
});
