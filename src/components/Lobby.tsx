"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtUsd, isFree, type TableDef } from "@/lib/config";
import { Chips, ChipsPair, FreeChipsCard } from "./FreeChips";
import { Usdc, UsdcPair } from "./Usdc";
import { useApp } from "./Providers";
import { ContinuePlaying } from "./MyTables";
import { Toast, usePoll } from "./ui";
import { IconSpadeFilled } from "@tabler/icons-react";

type LobbyTable = TableDef & {
  players: number;
  seats: ({ username: string; avatar: string; level: number } | null)[];
  inPlay: number;
  phase: string;
  handNo: number;
};

const TIER: Record<string, { label: string; color: string; grad: string }> = {
  free: { label: "FREE CHIPS", color: "#a78bfa", grad: "from-violet-500/20" },
  micro: { label: "MICRO", color: "#4ade80", grad: "from-emerald-500/20" },
  low: { label: "LOW", color: "#22d3ee", grad: "from-cyan-500/20" },
  mid: { label: "MID", color: "#c084fc", grad: "from-purple-500/20" },
  high: { label: "HIGH ROLLER", color: "#ffb800", grad: "from-amber-500/25" },
};

export default function Lobby() {
  const { authenticated, login } = useApp();
  const [data, setData] = useState<{
    tables: LobbyTable[];
    online: number;
    hands24h: number;
  } | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [toast, setToast] = useState<{
    msg: string;
    kind: "ok" | "error";
  } | null>(null);

  usePoll(async () => {
    const r = await fetch("/api/lobby", { cache: "no-store" }).then((x) => x.json());
    if (r.tables) setData(r);
  }, 4000);

  const tables = (data?.tables ?? []).filter((t) => filter === "all" || t.tier === filter || (filter === "hu" && t.maxSeats === 2));
  const real = tables.filter((t) => !isFree(t));
  const free = tables.filter((t) => isFree(t));
  const inPlay = (data?.tables ?? []).filter((t) => !isFree(t)).reduce((a, t) => a + t.inPlay, 0);
  const seated = (data?.tables ?? []).reduce((a, t) => a + t.players, 0);

  return (
    <div className="p-4 sm:p-6 max-w-[1400px] mx-auto">
      <ContinuePlaying />
      {/* hero */}
      <section className="relative overflow-hidden panel p-6 sm:p-8 mb-6">
        <div className="absolute inset-0 bg-gradient-to-r from-violet/25 via-transparent to-gold/15 pointer-events-none" />
        <IconSpadeFilled aria-hidden className="absolute -right-8 -top-8 w-[200px] h-[200px] opacity-[.07] rotate-12 pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex-1">
            <div className="inline-flex items-center gap-2 bg-black/30 border border-line rounded-full px-3 py-1 text-xs font-semibold text-muted mb-3">
              <span className="w-2 h-2 rounded-full bg-win" /> LIVE ON SOLANA · USDC
            </div>
            <h1 className="font-display text-4xl sm:text-5xl leading-[1.05]">
              Poker with <span className="text-gold">no rake</span>,
              <br className="hidden sm:block" /> no KYC, no custody.
            </h1>
            <p className="text-muted mt-3 max-w-xl">
              Sign in, top up with card or crypto, sit down. When you leave a table your chips go straight back to <b className="text-white">your</b> wallet.
              Network fees are on us.
            </p>
            {!authenticated && (
              <button className="btn btn-green text-lg mt-5" onClick={login}>
                Play now, it takes 10s
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3 md:w-[420px]">
            <Stat label="Online" value={data ? String(data.online) : "…"} />
            <Stat label="Seated" value={data ? String(seated) : "…"} />
            <Stat label="In play" value={data ? fmtUsd(inPlay) : "…"} gold />
            <Stat label="Hands 24h" value={data ? String(data.hands24h) : "…"} />
            <Stat label="Rake" value="0%" green />
            <Stat label="KYC" value="None" green />
          </div>
        </div>
      </section>

      <div className="flex items-center gap-2 mb-4 overflow-x-auto no-scrollbar">
        {[
          ["all", "All rooms"],
          ["free", "Free chips"],
          ["micro", "Micro"],
          ["low", "Low"],
          ["mid", "Mid"],
          ["high", "High roller"],
          ["hu", "Heads-up"],
        ].map(([k, l]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`chip-btn !px-4 font-display !text-[14px] ${filter === k ? "!bg-gold/15 !border-gold/60 text-white" : ""}`}
          >
            {l}
          </button>
        ))}
      </div>

      {real.length > 0 && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {real.map((t) => (
            <TableCard key={t.id} t={t} />
          ))}
        </div>
      )}
      {!data && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="panel h-[210px] animate-pulse" />
          ))}
        </div>
      )}
      {free.length > 0 && (
        <section className={real.length ? "mt-8" : ""}>
          <div className="flex items-end justify-between mb-3">
            <div>
              <h2 className="font-display text-2xl">Free tables</h2>
              <p className="text-sm text-muted">Practise with free chips. They have no cash value and can&apos;t be withdrawn.</p>
            </div>
          </div>
          <div className="mb-4">
            <FreeChipsCard compact onResult={(msg, kind) => setToast({ msg, kind })} />
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {free.map((t) => (
              <TableCard key={t.id} t={t} />
            ))}
          </div>
        </section>
      )}
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

/** An amount in the table's currency: USDC as "$1.00", free chips with the chip icon. */
function Amt({ t, v }: { t: TableDef; v: number }) {
  return isFree(t) ? <Chips v={v} /> : <Usdc v={v} />;
}

/** Blinds or a buy-in range, with a single chip icon at free tables. */
function Pair({ t, a, b, sep = "/" }: { t: TableDef; a: number; b: number; sep?: string }) {
  return isFree(t) ? <ChipsPair a={a} b={b} sep={sep} /> : <UsdcPair a={a} b={b} sep={sep} />;
}

function TableCard({ t }: { t: LobbyTable }) {
  const tier = TIER[t.tier];
  const full = t.players >= t.maxSeats;
  return (
    <Link
      href={`/table/${t.id}`}
      className={`group panel p-5 relative overflow-hidden hover:border-[#3a3e58] transition bg-gradient-to-br ${tier.grad} to-transparent`}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[11px] font-display tracking-wider" style={{ color: tier.color }}>
            {tier.label} · {t.maxSeats === 2 ? "HEADS-UP" : `${t.maxSeats}-MAX`}
          </div>
          <div className="font-display text-2xl mt-0.5">{t.name}</div>
          <div className="text-muted text-sm">{t.tagline}</div>
        </div>
        <div className="text-right">
          <div className="font-display text-xl text-white">
            <Pair t={t} a={t.sb} b={t.bb} />
          </div>
          <div className="text-xs text-muted">blinds</div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 mt-5">
        {t.seats.map((s, i) => (
          <div
            key={i}
            title={s?.username}
            className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg border ${s ? "bg-panel2 border-[#3a3e58]" : "border-dashed border-line text-muted/40"}`}
          >
            {s ? s.avatar : "+"}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-5">
        <div className="text-sm text-muted">
          Buy-in{" "}
          <span className="text-white font-semibold">
            <Pair t={t} a={t.minBuyin} b={t.maxBuyin} sep="–" />
          </span>
          {t.inPlay > 0 && (
            <>
              {" "}
              ·{" "}
              <span className="text-gold">
                <Amt t={t} v={t.inPlay} />
              </span>{" "}
              on table
            </>
          )}
        </div>
        <span className={`btn ${full ? "btn-dark" : "btn-green"} !py-1.5 !px-4 text-sm`}>{full ? "Watch" : t.players ? "Join" : "Open"}</span>
      </div>
      {t.phase !== "waiting" && (
        <div className="absolute top-3 right-1/2 translate-x-1/2 text-[10px] font-bold text-win bg-win/10 border border-win/30 rounded-full px-2 py-0.5">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-win mr-1 align-[1px]" />
          LIVE
        </div>
      )}
    </Link>
  );
}

function Stat({ label, value, gold, green }: { label: string; value: string; gold?: boolean; green?: boolean }) {
  return (
    <div className="bg-black/30 border border-line rounded-2xl px-3 py-3 text-center">
      <div className={`font-display text-xl ${gold ? "text-gold" : green ? "text-win" : "text-white"}`}>{value}</div>
      <div className="text-[11px] text-muted font-semibold uppercase tracking-wide">{label}</div>
    </div>
  );
}
