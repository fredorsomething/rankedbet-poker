"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TABLES, isFree, type TableDef } from "@/lib/config";
import { ChipIcon, ChipsPair } from "./FreeChips";
import { UsdcIcon, UsdcPair } from "./Usdc";
import { fmtStack, useMyTables, type MyTable } from "./MyTables";
import PokerTable from "./PokerTable";
import { useApp } from "./Providers";
import { useSettings } from "./Settings";
import { Modal, usePoll, useSize } from "./ui";
import {
  IconArrowLeft,
  IconArrowsMaximize,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconLayoutGrid,
  IconPlus,
  IconSquare,
  IconX,
} from "@tabler/icons-react";

const EXTRA_KEY = "rb:multiExtra";
const MODE_KEY = "rb:multiMode";
const SEL_KEY = "rb:multiSel";
type Mode = "single" | "grid";
type LobbyRow = { id: string; players: number; maxSeats: number; phase: string };

/** Columns × rows that give every table in the grid the most room, with no scrolling. */
function bestGrid(n: number, w: number, h: number) {
  const aspect = w > h ? 1.45 : 1; // a tile reads best a little wider than tall
  let best = { cols: 1, rows: n, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const tw = w / cols;
    const th = h / rows;
    const size = Math.min(tw / aspect, th);
    if (size > best.size + 1) best = { cols, rows, size };
  }
  return best;
}

const Blinds = ({ t }: { t: TableDef }) => (isFree(t) ? <ChipsPair a={t.sb} b={t.bb} /> : <UsdcPair a={t.sb} b={t.bb} />);

/**
 * Several tables at once. Two views: one table at a time with tabs to flick between them, or a
 * grid that fits them all on screen. Every table you're seated at is in it; you can add more.
 */
export default function MultiTable() {
  const { authenticated, login } = useApp();
  const { tables } = useMyTables();
  const { settings } = useSettings();
  const [extra, setExtra] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>("grid");
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [gridRef, gsize] = useSize<HTMLDivElement>();

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(EXTRA_KEY) || "[]") as string[];
        setExtra(v.filter((id) => TABLES.some((x) => x.id === id)));
      } catch {}
      const m = localStorage.getItem(MODE_KEY);
      setMode(m === "single" || m === "grid" ? m : window.innerWidth < 1024 ? "single" : "grid");
      setSel(localStorage.getItem(SEL_KEY));
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const saveExtra = (v: string[]) => {
    setExtra(v);
    localStorage.setItem(EXTRA_KEY, JSON.stringify(v));
  };
  const pickMode = (m: Mode) => {
    setMode(m);
    localStorage.setItem(MODE_KEY, m);
  };
  const select = (id: string) => {
    setSel(id);
    localStorage.setItem(SEL_KEY, id);
  };

  const seated = tables.map((t) => t.id);
  const ids = [...seated, ...extra.filter((id) => !seated.includes(id))];
  const defs = ids.map((id) => TABLES.find((t) => t.id === id) ?? tables.find((t) => t.id === id)?.def).filter((d): d is TableDef => !!d);
  const current = defs.find((d) => d.id === sel) ?? defs[0];
  const currentId = current?.id;
  const turnKey = tables
    .filter((t) => t.myTurn)
    .map((t) => t.id)
    .join(",");
  const turns = turnKey ? turnKey.split(",").length : 0;
  const info = (id: string): MyTable | undefined => tables.find((t) => t.id === id);

  // single view: jump to a table that needs you, unless the one you're on needs you too
  useEffect(() => {
    if (mode !== "single" || !settings.autoSwitch || !currentId || !turnKey) return;
    const waiting = turnKey.split(",");
    if (waiting.includes(currentId)) return;
    const t = setTimeout(() => setSel(waiting[0]), 0);
    return () => clearTimeout(t);
  }, [mode, settings.autoSwitch, currentId, turnKey]);

  useEffect(() => {
    if (currentId) document.getElementById(`mt-tab-${currentId}`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [currentId]);

  const step = (d: number) => {
    if (!current || defs.length < 2) return;
    const i = defs.findIndex((x) => x.id === current.id);
    select(defs[(i + d + defs.length) % defs.length].id);
  };
  const remove = (id: string) => saveExtra(extra.filter((x) => x !== id));
  const g = bestGrid(Math.max(1, defs.length), gsize.w, gsize.h);

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* header: view switcher and add */}
      <div className="flex items-center gap-2 px-2 sm:px-4 h-11 shrink-0 border-b border-line/60">
        <Link href="/" className="icon-btn" title="Back to the lobby">
          <IconArrowLeft size={17} />
          <span className="max-sm:hidden ml-1 text-sm font-display">Lobby</span>
        </Link>
        <div className="min-w-0 flex items-center gap-2.5 text-[13px] whitespace-nowrap overflow-hidden">
          <span className="font-semibold text-[15px] sm:text-base text-white">Multi-table</span>
          <span className="text-muted truncate">
            {defs.length ? `${defs.length} table${defs.length === 1 ? "" : "s"}` : "No tables yet"}
            {turns > 0 && <span className="text-gold font-semibold"> · your turn at {turns}</span>}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <div className="flex gap-0.5 rounded-xl bg-black/30 border border-line p-0.5" role="tablist" aria-label="View">
            <button
              className={`icon-btn !h-7 !min-w-8 ${mode === "single" ? "on" : "!bg-transparent !border-transparent text-muted"}`}
              onClick={() => pickMode("single")}
              title="One table at a time"
              aria-selected={mode === "single"}
              role="tab"
            >
              <IconSquare size={17} stroke={2} />
            </button>
            <button
              className={`icon-btn !h-7 !min-w-8 ${mode === "grid" ? "on" : "!bg-transparent !border-transparent text-muted"}`}
              onClick={() => pickMode("grid")}
              title="All tables in a grid"
              aria-selected={mode === "grid"}
              role="tab"
            >
              <IconLayoutGrid size={17} stroke={2} />
            </button>
          </div>
          {current && (
            <Link
              href={`/table/${current.id}`}
              className="icon-btn !h-8 whitespace-nowrap"
              title={`Leave multi-table and play just ${current.name}. Your other tables stay saved here.`}
            >
              <IconArrowsMaximize size={16} stroke={2} />
              <span className="max-sm:hidden ml-1 text-sm">Play one table</span>
            </Link>
          )}
          <button className="btn btn-green !py-1 !px-2.5 text-sm whitespace-nowrap" onClick={() => setAdding(true)}>
            <IconPlus size={16} stroke={2.6} />
            <span className="max-sm:hidden">Add tables</span>
          </button>
        </div>
      </div>

      {defs.length === 0 ? (
        <div className="flex-1 grid place-items-center p-4">
          <div className="panel p-8 text-center max-w-sm">
            <div className="font-display text-xl mb-4">No tables yet</div>
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-green text-lg" onClick={() => setAdding(true)}>
                <IconPlus size={18} stroke={2.6} /> Add tables
              </button>
              {!authenticated && (
                <button className="btn btn-violet text-lg" onClick={login}>
                  Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      ) : mode === "single" && current ? (
        <>
          {/* tabs */}
          <div className="flex items-center gap-1.5 px-2 sm:px-4 h-11 shrink-0 border-b border-line/60 bg-black/15">
            <button className="icon-btn !h-8" onClick={() => step(-1)} disabled={defs.length < 2} title="Previous table" aria-label="Previous table">
              <IconChevronLeft size={18} />
            </button>
            <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto no-scrollbar">
              {defs.map((d) => {
                const t = info(d.id);
                const on = d.id === current.id;
                return (
                  <div
                    key={d.id}
                    id={`mt-tab-${d.id}`}
                    className={`shrink-0 flex items-center rounded-lg border h-8 ${
                      t?.myTurn && !on
                        ? "turn-glow border-gold"
                        : on
                          ? "border-gold/70 bg-gold/10 text-white"
                          : "border-line bg-panel2 text-[#c9cbe0] hover:text-white"
                    }`}
                  >
                    <button className="flex items-center gap-1.5 pl-2.5 pr-2 h-full" onClick={() => select(d.id)}>
                      <span className="font-display text-sm whitespace-nowrap">{d.name}</span>
                      {t && (
                        <span className={`text-xs font-semibold flex items-center gap-0.5 opacity-90 ${t.currency !== "chips" && !t.myTurn ? "text-win" : ""}`}>
                          {t.currency === "chips" ? <ChipIcon /> : <UsdcIcon />}
                          {fmtStack(t, t.stack).replace("$", "")}
                        </span>
                      )}
                      {t?.myTurn && <span className="w-2 h-2 rounded-full bg-current" title="Your turn" />}
                    </button>
                    {!seated.includes(d.id) && (
                      <button
                        className="pr-2 pl-0.5 h-full text-xs text-muted hover:text-white"
                        onClick={() => remove(d.id)}
                        title="Remove"
                        aria-label={`Remove ${d.name}`}
                      >
                        <IconX size={13} stroke={2.4} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button className="icon-btn !h-8" onClick={() => step(1)} disabled={defs.length < 2} title="Next table" aria-label="Next table">
              <IconChevronRight size={18} />
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <PokerTable key={current.id} def={current} variant="multi" />
          </div>
        </>
      ) : (
        <div ref={gridRef} className="flex-1 min-h-0 p-2 sm:p-3">
          {gsize.w > 0 && (
            <div
              className="grid gap-2 sm:gap-3 h-full"
              style={{ gridTemplateColumns: `repeat(${g.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${g.rows}, minmax(0, 1fr))` }}
            >
              {defs.map((d) => (
                <div key={d.id} className="min-h-0 min-w-0">
                  <PokerTable def={d} variant="tile" onClose={seated.includes(d.id) ? undefined : () => remove(d.id)} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <AddTables
        open={adding}
        onClose={() => setAdding(false)}
        inView={ids}
        seated={seated}
        onToggle={(id) => {
          if (extra.includes(id)) remove(id);
          else {
            saveExtra([...extra, id]);
            select(id);
          }
        }}
      />
    </div>
  );
}

/** Popup: pick which other tables to add to the view. */
function AddTables({
  open,
  onClose,
  inView,
  seated,
  onToggle,
}: {
  open: boolean;
  onClose: () => void;
  inView: string[];
  seated: string[];
  onToggle: (id: string) => void;
}) {
  const [lobby, setLobby] = useState<Record<string, LobbyRow>>({});
  usePoll(
    async () => {
      if (!open) return;
      const r = (await fetch("/api/lobby", { cache: "no-store" }).then((x) => x.json())) as { tables?: LobbyRow[] };
      if (r.tables) setLobby(Object.fromEntries(r.tables.map((t) => [t.id, t])));
    },
    5000,
    [open],
  );
  const groups: [string, TableDef[]][] = [
    ["Real money · USDC", TABLES.filter((t) => !isFree(t))],
    ["Free chips", TABLES.filter((t) => isFree(t))],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Add tables" wide>
      <p className="text-sm text-muted -mt-2 mb-3">Tables you&apos;re seated at are always shown.</p>
      <div className="space-y-4">
        {groups.map(([label, list]) => (
          <div key={label}>
            <div className="text-[11px] font-bold uppercase tracking-wide text-muted mb-1.5">{label}</div>
            <div className="rounded-xl border border-line divide-y divide-line bg-panel2/40">
              {list.map((t) => {
                const row = lobby[t.id];
                const isSeated = seated.includes(t.id);
                const added = inView.includes(t.id);
                return (
                  <div key={t.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <div className="font-display leading-tight truncate">{t.name}</div>
                      <div className="text-xs text-muted flex items-center gap-1.5">
                        <Blinds t={t} />
                        <span>·</span>
                        <span className={row && row.players > 0 ? "text-win" : ""}>
                          {row ? row.players : "–"}/{t.maxSeats} players
                        </span>
                        {t.maxSeats === 2 && <span className="max-sm:hidden">· heads-up</span>}
                      </div>
                    </div>
                    {isSeated ? (
                      <span className="ml-auto text-xs font-bold text-gold whitespace-nowrap">Seated</span>
                    ) : (
                      <button
                        className={`ml-auto btn whitespace-nowrap !py-1 !px-3 text-sm ${added ? "btn-dark" : "btn-green"}`}
                        onClick={() => onToggle(t.id)}
                      >
                        {added ? <IconCheck size={15} stroke={2.6} /> : <IconPlus size={15} stroke={2.6} />}
                        {added ? "Added" : "Add"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <button className="btn btn-violet w-full mt-4" onClick={onClose}>
        Done
      </button>
    </Modal>
  );
}
