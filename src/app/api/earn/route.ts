import { handle, ok } from "@/lib/api";
import { EARN_AVAILABLE, loadReserve, reserveBlocked, supplyApy } from "@/lib/earn";

/** Public: live Kamino USDC savings rate. */
export const GET = handle(async () => {
  if (!EARN_AVAILABLE) return ok({ available: false, apy: 0 });
  const r = await loadReserve(60_000);
  return ok({ available: !reserveBlocked(r), reason: reserveBlocked(r), apy: supplyApy(r), protocol: "Kamino", tvl: r.totalSupply });
});
