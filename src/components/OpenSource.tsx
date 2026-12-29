import Link from "next/link";
import { IconBrandGithub, IconShieldCheck } from "@tabler/icons-react";
import { SITE } from "@/lib/site";

/** Lobby banner: the code behind every deal is public. */
export function OpenSourceBanner() {
  return (
    <div className="mb-4 rounded-xl border border-win/30 bg-gradient-to-r from-win/15 via-panel to-panel px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-3">
      <IconShieldCheck size={30} stroke={1.8} className="text-win shrink-0" />
      <div className="flex-1 min-w-[190px]">
        <div className="font-semibold text-white">Open source and provably fair</div>
        <div className="text-sm text-muted">Read our code. Check any deal yourself.</div>
      </div>
      <div className="flex gap-2 max-sm:w-full">
        <a
          href={SITE.repo}
          target="_blank"
          rel="noreferrer"
          className="btn btn-green h-10 !px-4 text-sm flex items-center justify-center gap-1.5 max-sm:flex-1"
        >
          <IconBrandGithub size={18} /> View code
        </a>
        <Link href="/fairness" className="chip-btn h-10 !px-4 text-sm flex items-center justify-center max-sm:flex-1">
          Check a hand
        </Link>
      </div>
    </div>
  );
}

/** Fairness page: where the parts that matter live, and which version is running. */
export function OpenSourcePanel() {
  const commit = process.env.NEXT_PUBLIC_COMMIT;
  const files: [string, string][] = [
    ["src/lib/poker/fair.ts", "Shuffle and deal"],
    ["src/lib/poker/fairCheck.ts", "The check your browser runs"],
    ["src/lib/poker/engine.ts", "Betting and pots"],
    ["src/lib/payments.ts", "Buy-ins and cash-outs"],
  ];
  return (
    <div className="panel p-5 text-sm text-[#c4c7dc]">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="font-display text-base text-white">Open source</div>
        <a href={SITE.repo} target="_blank" rel="noreferrer" className="chip-btn ml-auto inline-flex items-center gap-1.5">
          <IconBrandGithub size={16} /> View on GitHub
        </a>
      </div>
      <p>All of the code behind rankedbet.com is public. These are the parts that matter most:</p>
      <ul className="mt-3 grid sm:grid-cols-2 gap-2">
        {files.map(([path, label]) => (
          <li key={path}>
            <a
              href={`${SITE.repo}/blob/${commit || "main"}/${path}`}
              target="_blank"
              rel="noreferrer"
              className="block rounded-lg border border-line px-3 py-2 hover:border-[#3a3f58]"
            >
              <span className="font-semibold text-white">{label}</span>
              <span translate="no" className="notranslate block font-mono text-xs text-muted break-all">
                {path}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {commit && (
        <p className="mt-3 text-xs text-muted">
          This site was built from version{" "}
          <a href={`${SITE.repo}/commit/${commit}`} target="_blank" rel="noreferrer" translate="no" className="notranslate font-mono text-gold hover:underline">
            {commit.slice(0, 7)}
          </a>
        </p>
      )}
    </div>
  );
}
