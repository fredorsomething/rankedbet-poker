import Link from "next/link";
import { ARTICLES } from "@/lib/articles";
import { SITE_URL, pageMeta } from "@/lib/seo";
import { JsonLd } from "@/components/Prose";

export const metadata = pageMeta(
  "Poker guides",
  "Guides to no-KYC, no-rake poker on Solana: USDC tables, card and crypto deposits, provably fair dealing, PLO and Hold'em.",
  {
    alternates: { canonical: "/learn" },
  },
);

export default function LearnPage() {
  return (
    <div className="px-4 sm:px-8 py-8 max-w-[900px] mx-auto">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Poker guides",
          url: `${SITE_URL}/learn`,
          hasPart: ARTICLES.map((a) => ({ "@type": "Article", headline: a.title, url: `${SITE_URL}/learn/${a.slug}` })),
        }}
      />
      <h1 className="text-3xl sm:text-4xl font-bold text-white">Poker guides</h1>
      <p className="text-[#c3c6da] mt-2">How rankedbet.com works, and how to play: no KYC, no rake, USDC on Solana.</p>
      <div className="mt-5">
        <Link href="/" className="hero-play !text-[15px] !px-5 !py-2.5 rounded-lg inline-block">
          Play now
        </Link>
      </div>
      <ul className="mt-8 grid sm:grid-cols-2 gap-3">
        {ARTICLES.map((a) => (
          <li key={a.slug}>
            <Link href={`/learn/${a.slug}`} className="panel block p-4 h-full hover:border-[#3a3f58]">
              <div className="font-semibold text-white leading-snug">{a.title}</div>
              <div className="text-sm text-muted mt-1 line-clamp-2">{a.description}</div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
