import Link from "next/link";
import { notFound } from "next/navigation";
import { IconArrowRight } from "@tabler/icons-react";
import { ARTICLES, articleBySlug } from "@/lib/articles";
import { SITE_URL, pageMeta } from "@/lib/seo";
import { JsonLd, Prose, plain } from "@/components/Prose";

export const dynamicParams = false;
export const generateStaticParams = () => ARTICLES.map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const a = articleBySlug((await params).slug);
  if (!a) return {};
  return pageMeta(a.title, a.description, {
    alternates: { canonical: `/learn/${a.slug}` },
    openGraph: { type: "article", modifiedTime: a.updated },
  });
}

function PlayCta({ big = false }: { big?: boolean }) {
  return (
    <div className={`panel flex flex-wrap items-center gap-3 ${big ? "p-5 sm:p-6" : "p-4"}`}>
      <div className="min-w-0 flex-1">
        <div className={`font-semibold text-white ${big ? "text-lg" : ""}`}>Hold&apos;em and Omaha for USDC</div>
        <div className="text-sm text-muted">No KYC · No rake · Cash out to your own wallet</div>
      </div>
      <Link href="/" className="hero-play !text-[15px] !px-5 !py-2.5 rounded-lg">
        Play now
      </Link>
    </div>
  );
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = articleBySlug((await params).slug);
  if (!a) notFound();
  const url = `${SITE_URL}/learn/${a.slug}`;
  const related = a.related.map(articleBySlug).filter((x) => !!x);
  return (
    <div className="px-4 sm:px-8 py-8 max-w-[760px] mx-auto">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Article",
              headline: a.title,
              description: a.description,
              dateModified: a.updated,
              datePublished: a.updated,
              mainEntityOfPage: url,
              image: `${SITE_URL}/opengraph-image`,
              author: { "@type": "Organization", name: "rankedbet.com", url: SITE_URL },
              publisher: { "@type": "Organization", name: "rankedbet.com", url: SITE_URL },
            },
            {
              "@type": "FAQPage",
              mainEntity: a.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: plain(f.a) } })),
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "rankedbet.com", item: SITE_URL },
                { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE_URL}/learn` },
                { "@type": "ListItem", position: 3, name: a.title, item: url },
              ],
            },
          ],
        }}
      />
      <nav className="text-sm text-muted mb-3" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-white">
          Lobby
        </Link>{" "}
        /{" "}
        <Link href="/learn" className="hover:text-white">
          Guides
        </Link>
      </nav>
      <article>
        <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight">{a.title}</h1>
        <p className="text-[17px] text-[#c3c6da] mt-3">{a.description}</p>
        <div className="text-xs text-muted mt-2">
          Updated{" "}
          <time dateTime={a.updated}>
            {new Date(a.updated + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}
          </time>
        </div>
        <div className="mt-6">
          <PlayCta />
        </div>
        <div className="mt-8 space-y-8 text-[16px] leading-relaxed text-[#c9cbe0]">
          {a.sections.map((s) => (
            <section key={s.h}>
              <h2 className="text-xl sm:text-2xl font-semibold text-white mb-3">{s.h}</h2>
              <div className="space-y-4">
                {s.p.map((p, i) => (
                  <p key={i}>
                    <Prose text={p} />
                  </p>
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2 className="text-xl sm:text-2xl font-semibold text-white mb-3">FAQ</h2>
            <dl className="space-y-4">
              {a.faq.map((f) => (
                <div key={f.q}>
                  <dt className="font-semibold text-white">{f.q}</dt>
                  <dd className="mt-1">
                    <Prose text={f.a} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </article>
      <div className="mt-10">
        <PlayCta big />
      </div>
      {related.length > 0 && (
        <aside className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted mb-3">Related guides</h2>
          <ul className="space-y-2">
            {related.map((r) => (
              <li key={r.slug}>
                <Link href={`/learn/${r.slug}`} className="text-[#c9cbe0] hover:text-white inline-flex items-center gap-1.5">
                  {r.title} <IconArrowRight size={14} />
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <p className="text-xs text-muted mt-10">18+ only. Check the laws where you live before playing for real money.</p>
    </div>
  );
}
