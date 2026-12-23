"use client";

import { useRef, useState } from "react";
import { CASES, ROLLS, TIERS, caseById, prizeOf, returnOf } from "@/lib/house/cases";
import type { HouseRound } from "@/lib/house/rounds";
import { useApp } from "./Providers";
import { Chips, FreeClaim } from "./FreeChips";
import { GameTabs } from "./GameTabs";
import { HouseNote, RecentRounds, sleep, useHouse } from "./house";
import { Toast } from "./ui";
import {
  IconAnchor,
  IconBolt,
  IconCardsFilled,
  IconCrownFilled,
  IconDiamondFilled,
  IconFish,
  IconFishBoneFilled,
  IconFlameFilled,
  IconPlayCard2Filled,
  IconPokerChip,
} from "@tabler/icons-react";

type Case = (typeof CASES)[number];
type Tile = { tier: number; prize: number };

const TIER_ICON = [IconPokerChip, IconPlayCard2Filled, IconCardsFilled, IconDiamondFilled, IconFlameFilled, IconCrownFilled];
const CASE_ICON = { fish: IconFish, shark: IconFishBoneFilled, whale: IconAnchor };
const TILE = 124; // tile width plus gap
const WIN = 40; // where the prize sits on the reel
const LENGTH = 47;

const still = (c: Case): Tile[] => Array.from({ length: 13 }, (_, i) => tile(c, (i * 5) % 6));
const tile = (c: Case, tier: number): Tile => ({ tier, prize: prizeOf(c, tier) });

/** Where on the winning tile the reel stops, so it isn't always dead centre. */
const nudge = () => (Math.random() - 0.5) * (TILE - 40);

/** Passing tiles come up as often as the real odds, so the reel never fakes near misses. The prize is already decided. */
function filler(c: Case): Tile {
  let r = Math.random() * ROLLS;
  const t = c.prizes.findIndex(([, w]) => (r -= w) < 0);
  return tile(c, t < 0 ? 0 : t);
}

export default function Cases() {
  const { me, login, ready, refreshMe } = useApp();
  const house = useHouse("cases");
  const [id, setId] = useState<Case["id"]>("fish");
  const c = caseById(id)!;
  const [reel, setReel] = useState<{ tiles: Tile[]; x: number; ms: number } | null>(null);
  const [won, setWon] = useState<Tile | null>(null);
  const [fast, setFast] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chips, setChips] = useState<number | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const balance = chips ?? me?.playChips ?? 0;

  async function open() {
    if (!me) return login();
    if (busy) return;
    if (balance < c.price) return setToast({ msg: "You need more free chips", kind: "error" });
    setBusy(true);
    setWon(null);
    try {
      const r = await house.start<{ hash: string; chips: number; round: HouseRound }>("/api/house/cases", { case: c.id });
      const prize = tile(c, r.round.opened!.tier);
      house.remember(r.round.id, r.sent);
      setChips(r.chips - r.round.payout);
      const tiles = Array.from({ length: LENGTH }, (_, i) => (i === WIN ? prize : filler(c)));
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const ms = calm ? 0 : fast ? 1200 : 5200;
      setReel({ tiles, x: 0, ms: 0 });
      await sleep(40);
      strip.current?.getBoundingClientRect(); // settle at the start before the spin begins
      setReel({ tiles, x: WIN * TILE + (calm ? 0 : nudge()), ms });
      await sleep(ms + 150);
      setWon(prize);
      setChips(r.chips);
      house.add(r.round);
      await refreshMe();
      setChips(null);
    } catch (e) {
      setToast({ msg: (e as Error).message, kind: "error" });
      setChips(null);
      await refreshMe();
    } finally {
      setBusy(false);
    }
  }

  const tiles = reel?.tiles ?? still(c);
  const x = reel ? reel.x : 6 * TILE;
  return (
    <div className="p-3 sm:p-6 max-w-[920px] mx-auto">
      <GameTabs />
      <FreeClaim onResult={(msg, kind) => setToast({ msg, kind })} chips={balance} />

      <div className="grid grid-cols-3 gap-2 mb-3">
        {CASES.map((k) => {
          const Icon = CASE_ICON[k.id];
          const on = k.id === id;
          return (
            <button
              key={k.id}
              disabled={busy}
              aria-pressed={on}
              onClick={() => {
                setId(k.id);
                setReel(null);
                setWon(null);
              }}
              className={`rounded-xl border px-2 py-3 sm:py-4 flex flex-col items-center gap-1.5 transition disabled:opacity-60 ${on ? "" : "border-line hover:border-[#3a3f58]"}`}
              style={{ background: `radial-gradient(circle at 50% 25%, ${k.color}${on ? "40" : "1f"}, #13141f 72%)`, borderColor: on ? k.color : undefined }}
            >
              <Icon size={38} stroke={1.6} style={{ color: k.color }} />
              <span className="font-semibold text-sm sm:text-base">{k.name}</span>
              <Chips v={k.price} className="text-sm font-semibold text-gold" />
            </button>
          );
        })}
      </div>

      <div className="panel overflow-hidden">
        <div className="relative h-[168px] overflow-hidden bg-[#0e0f18]" aria-live="polite">
          <div
            ref={strip}
            className="absolute top-5 left-1/2 flex"
            style={{
              transform: `translate3d(${-(x + TILE / 2)}px,0,0)`,
              transition: reel?.ms ? `transform ${reel.ms}ms cubic-bezier(.12,.72,.12,1)` : "none",
              willChange: "transform",
            }}
          >
            {tiles.map((t, i) => (
              <div key={i} className="shrink-0 px-1" style={{ width: TILE }}>
                <PrizeTile t={t} lit={!!won && i === WIN} dim={!!won && i !== WIN} />
              </div>
            ))}
          </div>
          <div className="absolute inset-y-0 left-1/2 -ml-px w-0.5 bg-gold shadow-[0_0_10px_#ffb800] pointer-events-none" />
          <div className="absolute inset-y-0 left-0 w-16 sm:w-32 bg-gradient-to-r from-[#0e0f18] to-transparent pointer-events-none" />
          <div className="absolute inset-y-0 right-0 w-16 sm:w-32 bg-gradient-to-l from-[#0e0f18] to-transparent pointer-events-none" />
        </div>
        <div className="p-3 sm:p-4 border-t border-line flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="w-full sm:w-auto sm:flex-1 min-h-6 text-center sm:text-left">
            {won ? (
              <span className="pop inline-flex items-center gap-2 font-semibold">
                <span style={{ color: TIERS[won.tier].color }}>{TIERS[won.tier].name}</span>
                <Chips v={won.prize} className="text-gold" />
              </span>
            ) : (
              <span className="text-sm text-muted">{busy ? "Opening…" : "Every case pays something back."}</span>
            )}
          </div>
          <button className={`icon-btn !h-11 !px-3 gap-1.5 text-sm font-semibold ${fast ? "on" : ""}`} aria-pressed={fast} onClick={() => setFast((v) => !v)}>
            <IconBolt size={17} /> Fast
          </button>
          <button
            className="btn btn-green h-11 text-base flex-1 sm:flex-none sm:w-[200px] flex items-center justify-center gap-1.5"
            disabled={!ready || busy || (!!me && !house.state)}
            onClick={open}
          >
            {!me ? (
              "Sign in"
            ) : (
              <>
                Open for <Chips v={c.price} />
              </>
            )}
          </button>
        </div>
        {house.error && <div className="text-sm text-red-400 px-4 pb-3">{house.error}</div>}
      </div>
      <HouseNote hash={house.state?.hash}>
        On average the {c.name} pays back {(returnOf(c) * 100).toFixed(1)}% of its price.
      </HouseNote>

      <div className="text-xs uppercase tracking-wide text-muted mt-5 mb-2">What&apos;s in the {c.name}</div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {c.prizes.map(([, w], i) => (
          <div key={i}>
            <PrizeTile t={tile(c, i)} />
            <div className="text-center text-xs text-muted mt-1 tabular-nums">{Number(((w / ROLLS) * 100).toFixed(2))}%</div>
          </div>
        ))}
      </div>
      <RecentRounds rounds={house.state?.recent ?? []} sentFor={house.sentFor} />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

function PrizeTile({ t, lit = false, dim = false }: { t: Tile; lit?: boolean; dim?: boolean }) {
  const { name, color } = TIERS[t.tier];
  const Icon = TIER_ICON[t.tier];
  return (
    <div
      className={`h-32 rounded-xl border-b-4 flex flex-col items-center justify-center gap-1.5 transition duration-300 ${dim ? "opacity-35" : ""} ${lit ? "scale-105" : ""}`}
      style={{ background: `linear-gradient(180deg, #1a1c2a, ${color}38)`, borderColor: color, boxShadow: lit ? `0 0 24px ${color}99` : undefined }}
    >
      <Icon size={36} stroke={1.7} style={{ color }} />
      <span className="text-[13px] font-semibold">{name}</span>
      <Chips v={t.prize} className="text-[13px] font-semibold text-gold" />
    </div>
  );
}
