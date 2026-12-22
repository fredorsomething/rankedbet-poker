import "server-only";

/** GIF search for chat, from GIPHY. Off until GIPHY_API_KEY is set. */
const KEY = process.env.GIPHY_API_KEY || "";
export const GIFS_ENABLED = !!KEY;

export type Gif = { id: string; title: string; preview: string; url: string; w: number; h: number };

type GiphyImage = { url?: string; webp?: string; width?: string; height?: string };
type GiphyGif = { id: string; title?: string; images: Record<string, GiphyImage | undefined> };

export async function searchGifs(q: string, offset: number): Promise<Gif[]> {
  const params = new URLSearchParams({ api_key: KEY, limit: "24", offset: String(offset), rating: "pg-13", bundle: "messaging_non_clips" });
  if (q) params.set("q", q);
  const r = await fetch(`https://api.giphy.com/v1/gifs/${q ? "search" : "trending"}?${params}`, { next: { revalidate: 600 } });
  if (!r.ok) throw new Error(`GIPHY ${r.status}`);
  const j = (await r.json()) as { data: GiphyGif[] };
  return j.data.flatMap((g) => {
    const main = g.images.fixed_width;
    const small = g.images.fixed_width_small ?? main;
    const url = main?.webp || main?.url;
    if (!url || !main?.width || !main?.height) return [];
    return [
      { id: g.id, title: (g.title || "GIF").slice(0, 80), preview: small?.webp || small?.url || url, url, w: Number(main.width), h: Number(main.height) },
    ];
  });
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
