import { bad, body, handle, ok } from "@/lib/api";
import { authUserId, requireProfile, requireUser } from "@/lib/auth";
import { createPrivate, deletePrivate, findPrivate, myPrivateRooms } from "@/lib/game";
import type { Currency, Game } from "@/lib/config";

/** ?code=ABC123 finds a private room; otherwise lists the rooms you've created. */
export const GET = handle(async (req: Request) => {
  const code = new URL(req.url).searchParams.get("code");
  if (code) return ok({ room: await findPrivate(code) });
  const uid = await authUserId(req);
  return ok({ rooms: uid ? await myPrivateRooms(uid) : [] });
});

/** Create a private room: { game, currency, stake, seats }. */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ game: Game; currency: Currency; stake: string; seats: number }>(req);
  if (typeof b.stake !== "string") throw bad("Pick stakes");
  return ok({ room: await createPrivate(u, { game: b.game, currency: b.currency, stake: b.stake, seats: Number(b.seats) }) });
});

/** ?id=p-abc123 deletes a private table you created. */
export const DELETE = handle(async (req: Request) => {
  const uid = await authUserId(req);
  if (!uid) throw bad("Sign in required", 401);
  await deletePrivate(uid, new URL(req.url).searchParams.get("id") ?? "");
  return ok({ rooms: await myPrivateRooms(uid) });
});
