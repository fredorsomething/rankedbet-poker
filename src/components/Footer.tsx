"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TABLES } from "@/lib/config";
import { SITE } from "@/lib/site";
import { DiscordIcon, XIcon } from "./StatsBar";
import { IconMail, IconSpadeFilled } from "@tabler/icons-react";

const PAY = ["VISA", "Mastercard", "Apple Pay", "Solana", "USDC", "Tether", "Ethereum", "Bitcoin", "Base"];

function Col({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-muted uppercase tracking-[0.12em] text-[13px] mb-4">{title}</div>
      <ul className="space-y-3 text-[15px] text-[#d6d8e8]">{children}</ul>
    </div>
  );
}

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <li>
    <Link href={href} className="hover:text-gold transition-colors">
      {children}
    </Link>
  </li>
);

export default function Footer() {
  const path = usePathname();
  if (path?.startsWith("/table/")) return null; // keep the poker table full-screen
  const stakes = [
    { label: "Rookie tables", id: TABLES.find((t) => t.id.startsWith("rookie"))?.id },
    { label: "Heads-up duels", id: TABLES.find((t) => t.id.startsWith("duel"))?.id },
    { label: "Shark tables", id: TABLES.find((t) => t.id.startsWith("shark"))?.id },
    { label: "High rollers", id: TABLES.find((t) => t.tier === "high")?.id },
  ].filter((x): x is { label: string; id: string } => !!x.id);

  return (
    <footer className="relative mt-16 border-t border-line">
      <div className="absolute -top-px left-[6%] w-[260px] h-[3px] bg-gradient-to-r from-transparent via-gold to-transparent blur-[1px]" />
      <div className="absolute top-0 left-[4%] w-[320px] h-24 bg-gold/10 blur-3xl pointer-events-none" />
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-12 pb-8 relative">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_2fr]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="grid place-items-center w-10 h-10 rounded-xl bg-gold text-[#1a1204] shadow-[0_2px_0_#9a6c00]">
                <IconSpadeFilled size={24} />
              </span>
              <span className="font-display text-[34px] text-white tracking-wide">
                RANKED<span className="text-gold">BET</span>
              </span>
            </Link>
            <p className="text-muted mt-4 text-[15px]">The no-rake poker room on Solana.</p>
            <p className="text-muted mt-4 text-sm leading-relaxed max-w-sm">
              RankedBet is a peer-to-peer poker room{SITE.operator.toLowerCase() !== SITE.name.toLowerCase() ? ` operated by ${SITE.operator}` : ""}. Players
              compete against each other, never against the house, and balances stay in each player&apos;s own embedded wallet.
              {SITE.address && <span className="block mt-3">{SITE.address}</span>}
            </p>
            <a href={`mailto:${SITE.email}`} className="inline-flex items-center gap-2 text-muted hover:text-white text-sm mt-4">
              <IconMail size={17} />
              {SITE.email}
            </a>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
            <Col title="Information">
              <A href="/fairness">Provably Fair</A>
              <A href="/terms">Terms of Service</A>
              <A href="/privacy">Privacy Policy</A>
              <A href="/terms#responsible-gaming">Play Responsibly</A>
              <li>
                <a href={`mailto:${SITE.email}`} className="hover:text-gold transition-colors">
                  Contact Us
                </a>
              </li>
            </Col>
            <Col title="Play">
              <A href="/">Lobby</A>
              {stakes.map((s) => (
                <A key={s.id} href={`/table/${s.id}`}>
                  {s.label}
                </A>
              ))}
            </Col>
            <Col title="Additional">
              <A href="/rewards">Daily Rewards</A>
              <A href="/leaderboard">Leaderboard</A>
              <A href="/wallet">Earn on Balance</A>
              <A href="/wallet">Wallet</A>
            </Col>
            {(SITE.socials.x || SITE.socials.discord) && (
              <Col title="Social">
                {SITE.socials.x && (
                  <li>
                    <a href={SITE.socials.x} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-gold">
                      <XIcon /> Twitter
                    </a>
                  </li>
                )}
                {SITE.socials.discord && (
                  <li>
                    <a href={SITE.socials.discord} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-gold">
                      <DiscordIcon /> Discord
                    </a>
                  </li>
                )}
              </Col>
            )}
          </div>
        </div>

        <div className="mt-12 rounded-2xl bg-panel border border-line px-5 py-5 flex flex-wrap items-center justify-center lg:justify-between gap-x-8 gap-y-4">
          {PAY.map((p) => (
            <span key={p} className="font-display text-[19px] tracking-wide text-[#4b4f66] select-none">
              {p}
            </span>
          ))}
        </div>

        <div className="mt-8 flex flex-col lg:flex-row items-center gap-3 lg:gap-6 text-[13px] text-muted text-center">
          <span className="whitespace-nowrap">© {SITE.name} 2026. All rights reserved.</span>
          <span className="lg:mx-auto flex items-center gap-2 text-left">
            <span className="shrink-0 inline-grid place-items-center w-6 h-6 rounded-full border border-[#2775ca] text-[#5b9ae8] text-[10px] font-bold">
              18+
            </span>
            <span>
              By accessing this site you confirm that <b className="text-white">you are over 18</b> and allowed to play where you live.
            </span>
          </span>
          <span className="whitespace-nowrap">
            Gambling problem?{" "}
            <a href={SITE.helpUrl} target="_blank" rel="noreferrer" className="text-gold hover:underline">
              Reach out for help
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
