import { bad, handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { houseState } from "@/lib/house/rounds";

/** ?game=blackjack|cases: the next round's hash, any hand in progress and recent rounds. */
export const GET = handle(async (req: Request) => {
  const game = new URL(req.url).searchParams.get("game");
  if (game !== "blackjack" && game !== "cases") throw bad("Unknown game");
  const u = await requireUser(req);
  return ok(await houseState(u.id, game));
});
