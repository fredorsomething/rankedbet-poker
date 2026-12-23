"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { fmtChips, fmtUsd } from "@/lib/config";
import { levelFromXp } from "@/lib/progression";
import { useApp } from "./Providers";
import { spendableOf, useDeposit, useWallet } from "./hooks";
import { LevelShield } from "./ui";
import { ChipIcon } from "./FreeChips";
import { GAMES } from "./GameTabs";
import { MyTablesButton } from "./MyTables";
import { UsdcIcon } from "./Usdc";
import { useSettings } from "./Settings";
import {
  IconCards,
  IconGift,
  IconLayoutGrid,
  IconLogout,
  IconPlus,
  IconSettings,
  IconShieldCheck,
  IconTrendingUp,
  IconTrophy,
  IconUser,
  IconUsers,
  IconWallet,
} from "@tabler/icons-react";
import { Avatar } from "./icons";

const NAV = [
  { href: "/", label: "Lobby", icon: IconCards },
  { href: "/leaderboard", label: "Leaderboard", icon: IconTrophy },
  { href: "/players", label: "Players", icon: IconUsers },
  { href: "/rewards", label: "Rewards", icon: IconGift },
  { href: "/fairness", label: "Fairness", icon: IconShieldCheck },
];

const item = "flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-panel2";

/** Text logo: "rankedbet.com". When there's no room, the text wraps out of sight and only the mark stays. */
export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <Link
      href="/"
      aria-label="rankedbet.com"
      translate="no"
      className={`notranslate flex flex-wrap items-center overflow-hidden font-bold tracking-tight text-white leading-none ${size === "sm" ? "h-6 min-w-6 gap-2 text-[16px]" : "h-7 sm:h-8 min-w-7 sm:min-w-8 gap-x-1.5 sm:gap-x-2.5 text-sm sm:text-[19px]"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 5 KB mark, no optimiser needed */}
      <img src="/logo-mark.webp" alt="" width={48} height={48} className={size === "sm" ? "w-6 h-6" : "w-7 h-7 sm:w-8 sm:h-8"} />
      <span className={`flex items-center ${size === "sm" ? "h-6" : "h-7 sm:h-8"}`}>
        rankedbet<span className="text-gold">.com</span>
      </span>
    </Link>
  );
}

export default function TopNav() {
  const { ready, authenticated, me, login, logout } = useApp();
  const { info } = useWallet();
  const deposit = useDeposit();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const { open: openSettings } = useSettings();
  const canClaim = me && (me.lastDaily !== new Date().toISOString().slice(0, 10) || me.chipsClaimable);

  return (
    <header className="h-[64px] border-b border-line bg-[#0b0c14]/95 backdrop-blur flex items-center gap-2 sm:gap-3 px-2.5 sm:px-5">
      <Logo />
      <nav className="hidden md:flex items-center gap-1 lg:ml-3">
        {NAV.map((n) => {
          const active = n.href === "/" ? GAMES.some((g) => g.href === path) : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`relative flex items-center text-sm font-medium px-3 py-2 rounded-lg ${active ? "bg-white/[.08] text-white" : "text-[#a9adc6] hover:text-white"}`}
              title={n.label}
            >
              <n.icon size={18} stroke={1.8} className="min-[1360px]:mr-1.5" />
              <span className="hidden min-[1360px]:inline">{n.label}</span>
              {n.href === "/rewards" && canClaim && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto shrink-0 flex items-center gap-1 sm:gap-2">
        {/* signed in, settings live in the profile menu; signed out there's no menu, so keep a button */}
        {!(ready && authenticated && me) && (
          <button
            type="button"
            onClick={openSettings}
            title="Settings"
            className="max-sm:hidden grid place-items-center w-[38px] h-[38px] rounded-lg bg-panel2 border border-line hover:border-[#3a3f58] text-[#c9cbe0] hover:text-white"
          >
            <IconSettings size={19} stroke={1.8} />
          </button>
        )}
        {ready && authenticated && me ? (
          <>
            <MyTablesButton />
            <Link
              href="/rewards"
              title={me.chipsClaimable ? "Claim your free chips" : "Free chips for the free tables, blackjack and cases"}
              className="relative hidden lg:flex items-center gap-1.5 bg-panel2 border border-line rounded-lg px-3 py-1.5 hover:border-violet/60"
            >
              <ChipIcon className="text-lg" />
              <span className="text-[15px] font-semibold text-white">{fmtChips(me.playChips)}</span>
              {me.chipsClaimable && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500" />}
            </Link>
            <Link
              href="/wallet"
              className="flex items-center gap-1 sm:gap-2 bg-panel2 border border-line rounded-lg px-2 sm:px-3 h-9 sm:h-[38px] hover:border-violet/60"
            >
              <UsdcIcon className="text-base sm:text-lg" />
              <span className="text-[13px] sm:text-[15px] font-semibold text-win">{info ? fmtUsd(spendableOf(info)) : "…"}</span>
              {info?.earn?.on && info.earn.value > 0 && (
                <span title={`Earning ${(info.earn.apy * 100).toFixed(2)}% APY`} className="text-win -ml-1 max-sm:hidden">
                  <IconTrendingUp size={15} stroke={2.2} />
                </span>
              )}
            </Link>
            <button
              type="button"
              title="Deposit"
              className="btn btn-green !py-1.5 !px-3 text-sm max-sm:!px-0 max-sm:w-9 max-sm:h-9"
              disabled={!deposit.ready}
              onClick={() => deposit.ready && deposit.open()}
            >
              <IconPlus size={16} stroke={2.6} className="sm:hidden" />
              <span className="max-sm:hidden">Deposit</span>
            </button>
            <div className="relative">
              <button
                onClick={() => setMenu((v) => !v)}
                className="flex items-center gap-1 sm:gap-2 bg-panel2 border border-line rounded-lg px-1.5 sm:px-2 h-9 sm:h-[38px]"
              >
                <Avatar a={me.avatar} size={22} />
                <span className="max-[350px]:hidden inline-flex">
                  <LevelShield level={levelFromXp(me.xp)} owner={me.owner} />
                </span>
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-48 panel p-1.5 shadow-2xl" onMouseLeave={() => setMenu(false)}>
                  {me.username && (
                    <Link onClick={() => setMenu(false)} href={`/u/${me.username}`} className={item}>
                      <IconUser size={17} /> Profile
                    </Link>
                  )}
                  <Link onClick={() => setMenu(false)} href="/wallet" className={item}>
                    <IconWallet size={17} /> Wallet
                  </Link>
                  <Link onClick={() => setMenu(false)} href="/multi" className={item}>
                    <IconLayoutGrid size={17} /> Multi-table
                  </Link>
                  <button
                    onClick={() => {
                      setMenu(false);
                      openSettings();
                    }}
                    className={`w-full text-left ${item}`}
                  >
                    <IconSettings size={17} /> Settings
                  </button>
                  {[...GAMES.slice(1), ...NAV].map((n) => (
                    <Link key={n.href} onClick={() => setMenu(false)} href={n.href} className={`md:hidden ${item}`}>
                      <n.icon size={17} /> {n.label}
                    </Link>
                  ))}
                  <button
                    onClick={() => {
                      setMenu(false);
                      void logout();
                    }}
                    className={`w-full text-left ${item} text-red-400`}
                  >
                    <IconLogout size={17} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <button className="btn btn-violet" onClick={login} disabled={!ready}>
            Sign in
          </button>
        )}
      </div>
    </header>
  );
}
