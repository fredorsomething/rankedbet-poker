import { handle, ok } from "@/lib/api";
import { privyGetVault } from "@/lib/privy";

/** Public: the Earn vault users can opt into (chain, provider, live APY). */
export const GET = handle(async () => {
  const v = await privyGetVault();
  return ok({ vault: v });
});
