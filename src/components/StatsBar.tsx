"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { fmtUsd } from "@/lib/config";
import { SITE } from "@/lib/site";
import { usePoll } from "./ui";

type Stats = { online: number; hands24h: number; biggestPot24h: number; paidOut24h: number; earnApy: number | null };

export const STATS_BAR_H = 30;

export function XIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function DiscordIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

/** Thin band above the nav: live 24h numbers on the left, legal links and socials on the right. */
export default function StatsBar() {
  const [s, setS] = useState<Stats | null>(null);
  const load = useCallback(async () => {
    const r = await fetch("/api/stats", { cache: "no-store" });
    if (r.ok) setS(await r.json());
  }, []);
  usePoll(load, 30_000, []);

  const item = "flex items-center gap-1.5 whitespace-nowrap";
  return (
    <div style={{ height: STATS_BAR_H }} className="border-b border-line bg-[#08090f] text-[12.5px] text-muted flex items-center gap-4 sm:gap-6 px-3 sm:px-5 overflow-hidden">
      <span className="font-display text-[12px] text-[#c9cbe0] bg-panel2 border border-line rounded px-1.5 leading-[18px]">24H</span>
      <span className={item}>
        <span className="w-2 h-2 rounded-full bg-win shadow-[0_0_6px_#22c55e]" />
        <b className="text-[#c9cbe0] font-semibold">{s ? s.online.toLocaleString() : "…"}</b> online
      </span>
      <span className={item}>
        Hands <b className="text-[#c9cbe0] font-semibold">{s ? s.hands24h.toLocaleString() : "…"}</b>
      </span>
      <span className={`${item} max-sm:hidden`}>
        Biggest pot <b className="text-gold font-semibold">{s ? fmtUsd(s.biggestPot24h) : "…"}</b>
      </span>
      <span className={`${item} max-md:hidden`}>
        Paid out <b className="text-win font-semibold">{s ? fmtUsd(s.paidOut24h) : "…"}</b>
      </span>
      {s?.earnApy ? (
        <Link href="/wallet" className={`${item} max-lg:hidden hover:text-white`}>
          🌱 Earn <b className="text-win font-semibold">{(s.earnApy * 100).toFixed(2)}% APY</b>
        </Link>
      ) : null}
      <div className="ml-auto flex items-center gap-4 sm:gap-5 tracking-wide uppercase text-[11.5px]">
        <Link href="/privacy" className="hover:text-white max-sm:hidden">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:text-white max-sm:hidden">
          Terms &amp; Conditions
        </Link>
        {(SITE.socials.x || SITE.socials.discord) && <span className="w-px h-3.5 bg-line max-sm:hidden" />}
        {SITE.socials.x && (
          <a href={SITE.socials.x} target="_blank" rel="noreferrer" aria-label="X (Twitter)" className="hover:text-white">
            <XIcon />
          </a>
        )}
        {SITE.socials.discord && (
          <a href={SITE.socials.discord} target="_blank" rel="noreferrer" aria-label="Discord" className="hover:text-white">
            <DiscordIcon />
          </a>
        )}
      </div>
    </div>
  );
}
