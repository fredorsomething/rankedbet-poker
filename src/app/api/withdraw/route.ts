import { body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { completeWithdraw, prepareWithdraw } from "@/lib/payments";

export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ destination: string; amount: number }>(req);
  return ok(await prepareWithdraw(u, String(b.destination || "").trim(), Math.round(Number(b.amount))));
});

export const PUT = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ withdrawalId: string; signedTransaction: string }>(req);
  return ok(await completeWithdraw(u, String(b.withdrawalId), String(b.signedTransaction)));
});
