import "server-only";
import { db } from "./db";

/**
 * GIF search for chat, from GIPHY. Off until GIPHY_API_KEY is set.
 *
 * The key allows ~100 calls an hour, so every result is kept in Postgres and shared by all
 * servers (trending for an hour, searches for a day), and live calls stop at HOURLY_BUDGET.
 */
const KEY = process.env.GIPHY_API_KEY || "";
export const GIFS_ENABLED = !!KEY;
const HOURLY_BUDGET = Number(process.env.GIPHY_HOURLY_BUDGET || 90);
const TTL_TRENDING = "1 hour";
const TTL_SEARCH = "24 hours";

export type Gif = { id: string; title: string; preview: string; url: string; w: number; h: number };

type GiphyImage = { url?: string; webp?: string; width?: string; height?: string };
type GiphyGif = { id: string; title?: string; images: Record<string, GiphyImage | undefined> };

export class GifBusy extends Error {}

/** "  Funny   CAT " and "funny cat" share one cache entry. */
export const normQuery = (q: string) => q.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 50);

const mem = new Map<string, { at: number; gifs: Gif[] }>();

export async function searchGifs(rawQ: string, offset: number): Promise<Gif[]> {
  const q = normQuery(rawQ);
  const key = `${q}|${offset}`;
  const m = mem.get(key);
  if (m && Date.now() - m.at < 5 * 60_000) return m.gifs;

  const sql = await db();
  const ttl = q ? TTL_SEARCH : TTL_TRENDING;
  const [hit] = await sql<{ data: Gif[] }[]>`select data from gif_cache where key = ${key} and at > now() - ${ttl}::interval`;
  if (hit) {
    mem.set(key, { at: Date.now(), gifs: hit.data });
    return hit.data;
  }

  // one shared counter per clock hour; over budget, fall back to any older copy we have
  const hour = new Date().toISOString().slice(0, 13);
  const [{ n }] = await sql<{ n: number }[]>`
    insert into gif_budget (hour, n) values (${hour}, 1)
    on conflict (hour) do update set n = gif_budget.n + 1 returning n`;
  if (n > HOURLY_BUDGET) {
    const [stale] = await sql<{ data: Gif[] }[]>`select data from gif_cache where key = ${key}`;
    if (stale) return stale.data;
    throw new GifBusy("GIF search is busy right now, try again in a few minutes");
  }

  const params = new URLSearchParams({ api_key: KEY, limit: "24", offset: String(offset), rating: "pg-13", bundle: "messaging_non_clips" });
  if (q) params.set("q", q);
  const r = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?${params}`, { cache: "no-store" });
  if (r.status === 429) throw new GifBusy("GIF search is busy right now, try again in a few minutes");
  if (!r.ok) throw new Error(`GIPHY ${r.status}`);
  const j = (await r.json()) as { data: GiphyGif[] };
  const gifs = j.data.flatMap((g) => {
    const main = g.images.fixed_width;
    const small = g.images.fixed_width_small ?? main;
    const url = main?.webp || main?.url;
    if (!url || !main?.width || !main?.height) return [];
    return [
      { id: g.id, title: (g.title || "GIF").slice(0, 80), preview: small?.webp || small?.url || url, url, w: Number(main.width), h: Number(main.height) },
    ];
  });
  await sql`insert into gif_cache (key, data, at) values (${key}, ${sql.json(gifs as never)}, now())
            on conflict (key) do update set data = excluded.data, at = now()`;
  mem.set(key, { at: Date.now(), gifs });
  if (mem.size > 500) mem.delete(mem.keys().next().value!);
  return gifs;
}

/** Only GIPHY's own media hosts can be posted, so chat never loads images from anywhere else. */
export function validGifUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 400) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !/^(media\d?|i)\.giphy\.com$/.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}
