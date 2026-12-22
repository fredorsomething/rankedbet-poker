"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ACTION_MS, fmtChips, fmtUsd, type Currency, type TableDef } from "@/lib/config";
import { takePart, type ShuffleState } from "@/lib/shuffleClient";
import { ChipIcon } from "./FreeChips";
import { UsdcIcon } from "./Usdc";
import { useApp } from "./Providers";
import { useNow, usePoll } from "./ui";
import { IconArrowBackUp, IconArrowRight, IconCards, IconLayoutGrid } from "@tabler/icons-react";

export type MyTable = {
  id: string;
  name: string;
  currency: Currency;
  status: "reserved" | "active" | "sitout";
  stack: number;
  myTurn: boolean;
  deadline: number | null;
  inHand: boolean;
  def: TableDef;
  fair: ShuffleState;
};

type Last = { id: string; name: string };

const LAST_KEY = "rb:lastTable";
const LAST_MS = 30 * 60_000;

type Ctx = { tables: MyTable[]; refresh: () => Promise<void>; last: Last | null; rememberTable: (id: string, name: string) => void };
const MyTablesCtx = createContext<Ctx>({ tables: [], refresh: async () => {}, last: null, rememberTable: () => {} });
export const useMyTables = () => useContext(MyTablesCtx);

/** Polls the tables you're seated at, for the rejoin dock and the multi-table view. */
export function MyTablesProvider({ children }: { children: React.ReactNode }) {
  const { authenticated, api } = useApp();
  const [tables, setTables] = useState<MyTable[]>([]);
  const [last, setLast] = useState<Last | null>(null);

  const refresh = useCallback(async () => {
    if (!authenticated) return setTables([]);
    const r = await api<{ tables: MyTable[] }>("/api/my-tables").catch(() => null);
    if (!r) return;
    setTables(r.tables);
    // tables not on screen still get your numbers mixed into their shuffles
    for (const t of r.tables) if (t.status !== "reserved") void takePart(api, t.id, t.fair);
  }, [authenticated, api]);
  usePoll(refresh, 2500, [authenticated]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(LAST_KEY) || "null") as { id: string; name?: string; at: number } | null;
        if (v && v.name && Date.now() - v.at < LAST_MS) setLast({ id: v.id, name: v.name });
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const rememberTable = useCallback((id: string, name: string) => {
    localStorage.setItem(LAST_KEY, JSON.stringify({ id, name, at: Date.now() }));
    setLast((v) => (v?.id === id && v.name === name ? v : { id, name }));
  }, []);

  return <MyTablesCtx.Provider value={{ tables, refresh, last, rememberTable }}>{children}</MyTablesCtx.Provider>;
}

export const fmtStack = (t: { currency: Currency }, v: number) => (t.currency === "chips" ? fmtChips(v) : fmtUsd(v));

/** Which table is on screen right now, if any. */
function useHere() {
  const path = usePathname();
  return { path, here: path.startsWith("/table/") ? path.split("/")[2] : null, multi: path.startsWith("/multi") };
}

function Stack({ t }: { t: MyTable }) {
  return (
    <span className={`${t.currency === "chips" ? "text-gold" : "text-win"} flex items-center gap-1 font-semibold text-sm`}>
      {t.currency === "chips" ? <ChipIcon /> : <UsdcIcon />}
      {fmtStack(t, t.stack).replace("$", "")}
    </span>
  );
}

/** "Tables" button in the top bar: every table you're at, flashing yellow when it's your turn at one you're not looking at. */
export function MyTablesButton() {
  const { tables, last } = useMyTables();
  const { here } = useHere();
  const [open, setOpen] = useState(false);
  const lastDef = last && !tables.some((t) => t.id === last.id) && last.id !== here ? last : null;
  if (!tables.length && !lastDef) return null;
  const turn = tables.some((t) => t.myTurn && t.id !== here);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Your tables"
        className={`relative flex items-center gap-1.5 h-[38px] rounded-lg border px-2.5 font-display ${
          turn ? "turn-glow border-gold" : "bg-panel2 border-line text-white hover:border-gold/60"
        }`}
      >
        <IconCards size={19} stroke={1.8} />
        <span className="max-md:hidden">{turn ? "Your turn" : "Tables"}</span>
        {tables.length > 0 && (
          <span className={`min-w-5 h-5 px-1 rounded-full text-xs grid place-items-center ${turn ? "bg-[#2a1a00] text-gold" : "bg-gold text-[#2a1a00]"}`}>
            {tables.length}
          </span>
        )}
      </button>
      {open && <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />}
      {open && (
        // phones: pinned to the screen edges under the top bar so it never runs off screen
        <div className="z-50 panel p-1.5 shadow-2xl fixed inset-x-2 top-[60px] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[300px]">
          <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">{tables.length ? "Your tables" : "Last table"}</div>
          {tables.map((t) => (
            <Link
              key={t.id}
              href={`/table/${t.id}`}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-panel2 ${t.myTurn ? "bg-gold/10" : ""}`}
            >
              <span className="font-display truncate">{t.name}</span>
              <Stack t={t} />
              <span
                className={`ml-auto shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  t.myTurn ? "bg-gold text-[#2a1a00]" : t.id === here ? "bg-white/10 text-muted" : "bg-win/15 text-win"
                }`}
              >
                {t.myTurn ? "YOUR TURN" : t.id === here ? "Open" : t.status === "sitout" ? "Sitting out" : "Rejoin"}
              </span>
            </Link>
          ))}
          {lastDef && (
            <Link href={`/table/${lastDef.id}`} onClick={() => setOpen(false)} className="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-panel2">
              <span className="font-display">{lastDef.name}</span>
              <span className="ml-auto rounded-md px-2 py-0.5 text-[11px] font-bold bg-win/15 text-win inline-flex items-center gap-1">
                <IconArrowBackUp size={13} stroke={2.4} /> Back to table
              </span>
            </Link>
          )}
          <Link
            href="/multi"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 mt-1 px-2.5 py-2 rounded-lg border-t border-line text-[#c4b5fd] hover:bg-panel2 font-semibold text-sm"
          >
            <IconLayoutGrid size={16} /> Multi-table
          </Link>
        </div>
      )}
    </div>
  );
}

/** Floating "Your turn at X" when a table you're seated at needs you and it isn't on screen. */
export function TurnBanner() {
  const { tables } = useMyTables();
  const { here, multi } = useHere();
  const now = useNow(500);
  const t = multi ? null : tables.find((x) => x.myTurn && x.id !== here);
  if (!t) return null;
  const left = t.deadline ? Math.max(0, Math.ceil((t.deadline - now) / 1000)) : null;
  const pct = t.deadline ? Math.max(0, Math.min(1, (t.deadline - now) / ACTION_MS)) : 1;
  return (
    <div className="fixed top-[102px] left-1/2 -translate-x-1/2 z-40 pop">
      <Link
        href={`/table/${t.id}`}
        className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-gold bg-[#2a1f00] pl-3 pr-1.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,.5)] whitespace-nowrap"
      >
        <span className="absolute inset-y-0 left-0 bg-gold/25 turn-flash transition-[width] duration-500 ease-linear" style={{ width: `${pct * 100}%` }} />
        <span className="relative font-display text-gold">Your turn</span>
        <span className="relative text-sm text-white">
          at <b>{t.name}</b>
          {left !== null && <span className="text-white/70"> · {left}s</span>}
        </span>
        <span className="relative btn btn-gold !py-1 !px-3 text-sm">
          Play <IconArrowRight size={15} stroke={2.4} />
        </span>
      </Link>
    </div>
  );
}

/** Lobby section: jump straight back into the tables you're at (or the one you just left). */
export function ContinuePlaying() {
  const { tables, last } = useMyTables();
  const lastDef = !tables.length && last ? last : null;
  if (!tables.length && !lastDef) return null;
  return (
    <section className="mb-5">
      <div className="flex items-center gap-3 mb-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Your tables</h2>
        {tables.length >= 2 && (
          <Link href="/multi" className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-[#c4b5fd] hover:underline">
            <IconLayoutGrid size={15} /> Play all {tables.length}
          </Link>
        )}
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {tables.map((t) => (
          <Link
            key={t.id}
            href={`/table/${t.id}`}
            className={`panel flex items-center gap-3 px-4 py-3 hover:border-[#3a3f58] ${t.myTurn ? "!border-gold shadow-[0_0_24px_rgba(255,184,0,.2)]" : ""}`}
          >
            <div className="min-w-0">
              <div className="font-display text-lg leading-tight truncate">{t.name}</div>
              <div className="flex items-center gap-2 text-xs text-muted">
                <Stack t={t} />
                <span>{t.status === "sitout" ? "sitting out" : t.inHand ? "in a hand" : "seated"}</span>
              </div>
            </div>
            <span className={`ml-auto btn whitespace-nowrap !py-1.5 text-sm ${t.myTurn ? "btn-gold turn-flash" : "btn-green"}`}>
              {t.myTurn ? "Your turn" : "Rejoin"} <IconArrowRight size={15} stroke={2.4} />
            </span>
          </Link>
        ))}
        {lastDef && (
          <Link href={`/table/${lastDef.id}`} className="panel flex items-center gap-3 px-4 py-3 hover:border-[#3a3f58]">
            <div>
              <div className="font-display text-lg leading-tight">{lastDef.name}</div>
              <div className="text-xs text-muted">Last played</div>
            </div>
            <span className="ml-auto btn btn-green !py-1.5 text-sm">
              <IconArrowBackUp size={16} stroke={2.4} /> Rejoin
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}
