import { bad, body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import type { BjAction } from "@/lib/house/blackjack";
import { dealBlackjack, playBlackjack } from "@/lib/house/rounds";

const HEX64 = /^[0-9a-f]{64}$/;
const ACTIONS: BjAction[] = ["hit", "stand", "double", "split"];

/** Free-chip blackjack. { action: "deal", bet, hash, clientSeed } or { action, id, step }. */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ action: "deal" | BjAction; bet?: number; hash?: string; clientSeed?: string; id?: string; step?: number }>(req);
  if (b.action === "deal") {
    if (!HEX64.test(String(b.hash)) || !HEX64.test(String(b.clientSeed))) throw bad("Expected 64 hex characters");
    return ok(await dealBlackjack(u.id, Number(b.bet), { hash: b.hash!, clientSeed: b.clientSeed! }));
  }
  if (!ACTIONS.includes(b.action)) throw bad("Invalid action");
  return ok(await playBlackjack(u.id, String(b.id), b.action, Number(b.step)));
});
