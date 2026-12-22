import { bad, handle, ok } from "@/lib/api";
import { authUserId } from "@/lib/auth";
import { GIFS_ENABLED, GifBusy, searchGifs } from "@/lib/gifs";

/** ?q= search (or trending when empty), ?offset= for more. ?probe only says whether GIFs are on. Signed-in players only. */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  if (!GIFS_ENABLED || url.searchParams.has("probe")) return ok({ enabled: GIFS_ENABLED, gifs: [] });
  if (!(await authUserId(req))) throw bad("Sign in to send GIFs", 401);
  const q = url.searchParams.get("q") || "";
  // pages of 24 only, so every request lines up with a cached page
  const raw = Math.max(0, Math.floor(Number(url.searchParams.get("offset")) || 0));
  const offset = Math.min(raw - (raw % 24), 240);
  try {
    return ok({ enabled: true, gifs: await searchGifs(q, offset) });
  } catch (e) {
    if (e instanceof GifBusy) throw bad(e.message, 429);
    console.error(e);
    throw bad("GIF search isn't available right now", 502);
  }
});
