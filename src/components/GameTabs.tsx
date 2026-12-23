"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCards, IconPackage, IconSpade } from "@tabler/icons-react";

export const GAMES = [
  { href: "/", label: "Poker", icon: IconSpade },
  { href: "/blackjack", label: "Blackjack", icon: IconCards },
  { href: "/cases", label: "Cases", icon: IconPackage },
];

/** Switch between games. Sits at the top of the lobby and of each game. */
export function GameTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Games" className="grid grid-cols-3 gap-1.5 mb-3 sm:flex">
      {GAMES.map((g) => {
        const on = path === g.href;
        return (
          <Link
            key={g.href}
            href={g.href}
            aria-current={on ? "page" : undefined}
            className={`flex items-center justify-center gap-1.5 h-10 px-3 sm:px-5 rounded-xl border text-sm font-semibold transition-colors ${
              on ? "bg-violet/20 border-violet text-white" : "bg-panel border-line text-muted hover:text-white hover:border-[#3a3f58]"
            }`}
          >
            <g.icon size={18} stroke={1.9} /> {g.label}
          </Link>
        );
      })}
    </nav>
  );
}
