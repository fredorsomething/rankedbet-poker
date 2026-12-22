import Link from "next/link";

export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="px-4 sm:px-8 py-8 max-w-[900px] mx-auto">
      <div className="text-sm text-muted mb-2">
        <Link href="/" className="hover:text-white">
          Lobby
        </Link>{" "}
        / {title}
      </div>
      <h1 className="font-display text-3xl sm:text-4xl text-white">{title}</h1>
      <div className="text-muted text-sm mt-2">Last updated: {updated}</div>
      <article className="legal panel p-5 sm:p-8 mt-6">{children}</article>
    </div>
  );
}
