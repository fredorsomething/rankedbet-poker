import { bad, body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { completeEarn, prepareEarn, setEarn } from "@/lib/payments";
import { EARN_AVAILABLE, EARN_FEE_BPS, loadReserve, netApy, reserveBlocked, supplyApy } from "@/lib/earn";

/** Public: live Kamino USDC savings rate. */
export const GET = handle(async () => {
  if (!EARN_AVAILABLE) return ok({ available: false, apy: 0 });
  const r = await loadReserve(60_000);
  return ok({
    available: !reserveBlocked(r),
    reason: reserveBlocked(r),
    apy: netApy(r),
    grossApy: supplyApy(r),
    feePct: EARN_FEE_BPS / 100,
    protocol: "Kamino",
    tvl: r.totalSupply,
  });
});

/** Start a savings move: { kind: 'deposit' | 'withdraw', amount?: micro-USDC | 'all' } */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ kind: string; amount?: number | "all" }>(req);
  if (b.kind !== "deposit" && b.kind !== "withdraw") throw bad("Unknown savings action");
  const amount = b.amount === undefined || b.amount === "all" ? "all" : Number(b.amount);
  if (amount !== "all" && (!Number.isFinite(amount) || amount <= 0)) throw bad("Invalid amount");
  return ok(await prepareEarn(u, b.kind, amount));
});

/** Finish a savings move with the wallet-signed transaction. */
export const PUT = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ earnId: string; signedTransaction: string }>(req);
  return ok(await completeEarn(u, String(b.earnId), String(b.signedTransaction)));
});

/** Switch auto-savings on or off: { on: boolean } */
export const PATCH = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ on: boolean }>(req);
  return ok(await setEarn(u, Boolean(b.on)));
});
