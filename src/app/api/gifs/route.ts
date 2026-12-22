import { bad, handle, ok } from "@/lib/api";
import { GIFS_ENABLED, searchGifs } from "@/lib/gifs";

/** ?q= search (or trending when empty), ?offset= for more. ?probe only says whether GIFs are on. */
export const GET = handle(async (req: Request) => {
  const url = new URL(req.url);
  if (!GIFS_ENABLED || url.searchParams.has("probe")) return ok({ enabled: GIFS_ENABLED, gifs: [] });
  const q = (url.searchParams.get("q") || "").trim().slice(0, 50);
  const offset = Math.min(Math.max(0, Math.floor(Number(url.searchParams.get("offset")) || 0)), 480);
  try {
    return ok({ enabled: true, gifs: await searchGifs(q, offset) });
  } catch (e) {
    console.error(e);
    throw bad("GIF search isn't available right now", 502);
  }
});
