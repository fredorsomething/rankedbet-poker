"use client";

import Link from "next/link";
import { useState } from "react";
import { DAILY_CHIPS, fmtChips, fmtUsd, isFree, type TableDef } from "@/lib/config";
import { Chips, ChipsPair, useFreeChips } from "./FreeChips";
import { UsdcPair } from "./Usdc";
import { useApp } from "./Providers";
import { ContinuePlaying } from "./MyTables";
import { Toast, usePoll } from "./ui";

type LobbyTable = TableDef & {
  players: number;
  seats: ({ username: string; avatar: string; level: number } | null)[];
  inPlay: number;
  phase: string;
  handNo: number;
};

const FILTERS = [
  ["all", "All"],
  ["micro", "Micro"],
  ["low", "Low"],
  ["mid", "Mid"],
  ["high", "High"],
  ["hu", "Heads-up"],
] as const;

export default function Lobby() {
  const { authenticated, login } = useApp();
  const [data, setData] = useState<{ tables: LobbyTable[]; online: number; hands24h: number } | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);

  usePoll(async () => {
    const r = await fetch("/api/lobby", { cache: "no-store" }).then((x) => x.json());
    if (r.tables) setData(r);
  }, 4000);

  const all = data?.tables ?? [];
  const match = (t: LobbyTable) => filter === "all" || t.tier === filter || (filter === "hu" && t.maxSeats === 2);
  const real = all.filter((t) => !isFree(t) && match(t));
  const free = all.filter((t) => isFree(t) && (filter === "all" || (filter === "hu" && t.maxSeats === 2)));
  const inPlay = all.filter((t) => !isFree(t)).reduce((a, t) => a + t.inPlay, 0);
  const seated = all.reduce((a, t) => a + t.players, 0);

  return (
    <div className="p-4 sm:p-6 max-w-[1100px] mx-auto">
      {!authenticated && (
        <div className="panel flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4 mb-5">
          <div className="flex-1">
            <div className="font-display text-xl">No rake. No KYC.</div>
            <div className="text-sm text-muted">USDC poker on Solana. Your balance stays in your own wallet.</div>
          </div>
          <button className="btn btn-green" onClick={login}>
            Sign in to play
          </button>
        </div>
      )}
      <ContinuePlaying />

      <div className="flex items-center gap-3 mb-3">
        <div className="flex gap-1 overflow-x-auto no-scrollbar">
          {FILTERS.map(([k, l]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap ${filter === k ? "bg-white/10 text-white" : "text-muted hover:text-white"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="ml-auto hidden md:flex items-center gap-4 text-[13px] text-muted whitespace-nowrap">
          <span>
            <b className="text-white font-medium">{data?.online ?? "…"}</b> online
          </span>
          <span>
            <b className="text-white font-medium">{data ? seated : "…"}</b> seated
          </span>
          <span>
            <b className="text-gold font-medium">{data ? fmtUsd(inPlay) : "…"}</b> in play
          </span>
        </div>
      </div>

      {!data ? <div className="panel h-[360px] animate-pulse" /> : real.length > 0 && <TableList tables={real} />}

      {free.length > 0 && (
        <section className="mt-7">
          <div className="flex items-center gap-3 mb-2">
            <h2 className="font-display text-lg">Free tables</h2>
            <span className="text-xs text-muted max-sm:hidden">Play money, no cash value</span>
            <FreeClaim onResult={(msg, kind) => setToast({ msg, kind })} />
          </div>
          <TableList tables={free} />
        </section>
      )}
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

/** Blinds or a buy-in range, in the table's currency. */
function Pair({ t, a, b, sep = "/" }: { t: TableDef; a: number; b: number; sep?: string }) {
  return isFree(t) ? <ChipsPair a={a} b={b} sep={sep} /> : <UsdcPair a={a} b={b} sep={sep} />;
}

function TableList({ tables }: { tables: LobbyTable[] }) {
  return (
    <div className="panel overflow-hidden">
      <div className="grid grid-cols-[1fr_auto_auto] sm:grid-cols-[1.2fr_1fr_1.2fr_1fr_auto] gap-x-4 px-4 py-2 text-[11px] uppercase tracking-wide text-muted border-b border-line">
        <span>Table</span>
        <span className="max-sm:hidden">Blinds</span>
        <span className="max-sm:hidden">Buy-in</span>
        <span>Players</span>
        <span className="w-[68px]" />
      </div>
      {tables.map((t) => (
        <Row key={t.id} t={t} />
      ))}
    </div>
  );
}

function Row({ t }: { t: LobbyTable }) {
  const full = t.players >= t.maxSeats;
  const live = t.phase !== "waiting";
  return (
    <Link
      href={`/table/${t.id}`}
      className="grid grid-cols-[1fr_auto_auto] sm:grid-cols-[1.2fr_1fr_1.2fr_1fr_auto] gap-x-4 items-center px-4 py-3 border-b border-line last:border-b-0 hover:bg-white/[.03] transition-colors"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white truncate">{t.name}</span>
          {live && <span className="w-1.5 h-1.5 rounded-full bg-win shrink-0" title="Hand in progress" />}
        </div>
        <div className="text-xs text-muted">
          {t.maxSeats === 2 ? "Heads-up" : `${t.maxSeats}-max`}
          <span className="sm:hidden">
            {" "}
            · <Pair t={t} a={t.sb} b={t.bb} />
          </span>
        </div>
      </div>
      <div className="max-sm:hidden text-sm text-white">
        <Pair t={t} a={t.sb} b={t.bb} />
      </div>
      <div className="max-sm:hidden text-sm text-[#c3c6da]">
        <Pair t={t} a={t.minBuyin} b={t.maxBuyin} sep="–" />
      </div>
      <div className="flex items-center gap-2">
        <div className="flex gap-1">
          {t.seats.map((s, i) => (
            <span key={i} title={s?.username} className={`w-2 h-2 rounded-full ${s ? "bg-win" : "bg-white/12"}`} />
          ))}
        </div>
        <span className="text-xs text-muted tabular-nums">
          {t.players}/{t.maxSeats}
        </span>
      </div>
      <span className={`btn ${full ? "btn-dark" : "btn-green"} !py-1 !px-0 w-[68px] text-sm`}>{full ? "Watch" : "Join"}</span>
    </Link>
  );
}

/** Daily free-chip claim, inline next to the free tables heading. */
function FreeClaim({ onResult }: { onResult: (msg: string, kind: "ok" | "error") => void }) {
  const { chips, claimable, signedIn, claim, busy } = useFreeChips();
  return (
    <div className="ml-auto flex items-center gap-2.5">
      {signedIn && <Chips v={chips} className="text-sm text-white font-medium" />}
      {(!signedIn || claimable) && (
        <button
          className="btn btn-violet !py-1 !px-3 text-sm"
          disabled={busy}
          onClick={async () => {
            try {
              const r = await claim();
              if (r) onResult(`+${fmtChips(r.claimed)} free chips`, "ok");
            } catch (e) {
              onResult((e as Error).message, "error");
            }
          }}
        >
          {busy ? "Claiming…" : `Claim ${fmtChips(DAILY_CHIPS)}`}
        </button>
      )}
    </div>
  );
}
