"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { fmtUsd } from "@/lib/config";
import { SITE } from "@/lib/site";
import { useWallet } from "./hooks";
import { LanguagePicker } from "./Language";
import { usePoll } from "./ui";
import { IconBrandDiscordFilled, IconBrandX, IconTrendingUp } from "@tabler/icons-react";

let visitor: string | null = null;
/** Random id for this browser, so everyone with the site open is counted once. */
function visitorId() {
  if (visitor) return visitor;
  try {
    visitor = localStorage.getItem("rb:visitor");
  } catch {}
  if (!visitor) {
    visitor = crypto.randomUUID();
    try {
      localStorage.setItem("rb:visitor", visitor);
    } catch {}
  }
  return visitor;
}

type Stats = { online: number; hands: number; biggestPot: number; paidOut: number; earnApy: number | null };

export const STATS_BAR_H = 30;

export function XIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return <IconBrandX className={className} stroke={2} aria-hidden />;
}

export function DiscordIcon({ className = "w-4 h-4" }: { className?: string }) {
  return <IconBrandDiscordFilled className={className} aria-hidden />;
}

/** Thin band above the nav: all-time numbers on the left, legal links and socials on the right. */
export default function StatsBar() {
  const [s, setS] = useState<Stats | null>(null);
  const { info } = useWallet();
  const load = useCallback(async () => {
    const r = await fetch(`/api/stats?v=${visitorId()}`, { cache: "no-store" });
    if (r.ok) setS(await r.json());
  }, []);
  usePoll(load, 30_000, []);

  const item = "flex items-center gap-1.5 whitespace-nowrap";
  return (
    <div
      style={{ height: STATS_BAR_H }}
      className="border-b border-line bg-[#08090f] text-[12.5px] text-muted flex items-center gap-4 sm:gap-6 px-3 sm:px-5 overflow-hidden"
    >
      {/* live count, then all-time numbers */}
      <span className={item}>
        <span className="w-2 h-2 rounded-full bg-win shadow-[0_0_6px_#22c55e]" />
        <b className="text-[#c9cbe0] font-semibold">{s ? s.online.toLocaleString() : "…"}</b> online
      </span>
      <span className={item}>
        Hands played <b className="text-[#c9cbe0] font-semibold">{s ? s.hands.toLocaleString() : "…"}</b>
      </span>
      <span className={`${item} max-md:hidden`}>
        Paid out <b className="text-win font-semibold">{s ? fmtUsd(s.paidOut) : "…"}</b>
      </span>
      {/* no need to advertise Earn to someone already using it */}
      {s?.earnApy && !info?.earn.on ? (
        <Link href="/wallet" className={`${item} max-lg:hidden hover:text-white`}>
          <IconTrendingUp size={14} stroke={2.2} className="text-win" /> Earn <b className="text-win font-semibold">{(s.earnApy * 100).toFixed(2)}% APY</b>
        </Link>
      ) : null}
      <div className="ml-auto flex items-center gap-4 sm:gap-5 text-[12px]">
        <Link href="/privacy" className="hover:text-white max-sm:hidden">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-white max-sm:hidden">
          Terms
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
        <span className="w-px h-3.5 bg-line" />
        <LanguagePicker />
      </div>
    </div>
  );
}
