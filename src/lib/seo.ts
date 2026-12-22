import type { Metadata } from "next";

export const SITE_URL = "https://rankedbet.com";

/**
 * Title + description for a page, repeated into the Open Graph and X tags (a page's own openGraph
 * replaces the root one entirely, so the shared fields are set here every time).
 */
export function pageMeta(title: string, description: string, extra: Partial<Metadata> = {}): Metadata {
  const full = `${title} · rankedbet.com`;
  return {
    title,
    description,
    openGraph: { type: "website", siteName: "rankedbet.com", locale: "en_US", title: full, description, ...(extra.openGraph ?? {}) },
    twitter: { card: "summary_large_image", site: "@rankedbet", title: full, description },
    ...extra,
  };
}
