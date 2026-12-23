import type { MetadataRoute } from "next";
import { ARTICLES } from "@/lib/articles";
import { TABLES } from "@/lib/config";
import { SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly" = "weekly", lastModified?: string) => ({
    url: `${SITE_URL}${path}`,
    priority,
    changeFrequency,
    ...(lastModified ? { lastModified } : {}),
  });
  return [
    page("", 1, "daily"),
    page("/learn", 0.8),
    ...ARTICLES.map((a) => page(`/learn/${a.slug}`, 0.7, "monthly", a.updated)),
    page("/blackjack", 0.5, "monthly"),
    page("/cases", 0.5, "monthly"),
    page("/leaderboard", 0.5, "daily"),
    page("/players", 0.4, "daily"),
    page("/rewards", 0.5),
    page("/fairness", 0.6, "monthly"),
    ...TABLES.map((t) => page(`/table/${t.id}`, 0.4, "daily")),
    page("/terms", 0.2, "monthly"),
    page("/privacy", 0.2, "monthly"),
  ];
}
