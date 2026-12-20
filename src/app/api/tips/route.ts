import { body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { completeTip, prepareTip } from "@/lib/social";

/** Start a tip: { to: username, amount: micro-USDC } */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ to: string; amount: number }>(req);
  return ok(await prepareTip(u, String(b.to || ""), Math.round(Number(b.amount))));
});

/** Finish a tip with the wallet-signed transaction. */
export const PUT = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ tipId: string; signedTransaction: string }>(req);
  return ok(await completeTip(u, String(b.tipId), String(b.signedTransaction)));
});
