"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ACTION_MS } from "@/lib/config";
import { TABLES, fmtChips, fmtUsd, type Currency } from "@/lib/config";
import { ChipIcon } from "./FreeChips";
import { UsdcIcon } from "./Usdc";
import { useApp } from "./Providers";
import { useNow, usePoll } from "./ui";

export type MyTable = {
  id: string;
  name: string;
  currency: Currency;
  status: "reserved" | "active" | "sitout";
  stack: number;
  myTurn: boolean;
  deadline: number | null;
  inHand: boolean;
};

const LAST_KEY = "rb:lastTable";
const LAST_MS = 30 * 60_000;

type Ctx = { tables: MyTable[]; refresh: () => Promise<void>; last: string | null; rememberTable: (id: string) => void };
const MyTablesCtx = createContext<Ctx>({ tables: [], refresh: async () => {}, last: null, rememberTable: () => {} });
export const useMyTables = () => useContext(MyTablesCtx);

/** Polls the tables you're seated at, for the rejoin dock and the multi-table view. */
export function MyTablesProvider({ children }: { children: React.ReactNode }) {
  const { authenticated, api } = useApp();
  const [tables, setTables] = useState<MyTable[]>([]);
  const [last, setLast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!authenticated) return setTables([]);
    const r = await api<{ tables: MyTable[] }>("/api/my-tables").catch(() => null);
    if (r) setTables(r.tables);
  }, [authenticated, api]);
  usePoll(refresh, 2500, [authenticated]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(LAST_KEY) || "null") as { id: string; at: number } | null;
        if (v && Date.now() - v.at < LAST_MS && TABLES.some((x) => x.id === v.id)) setLast(v.id);
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const rememberTable = useCallback((id: string) => {
    localStorage.setItem(LAST_KEY, JSON.stringify({ id, at: Date.now() }));
    setLast(id);
  }, []);

  return <MyTablesCtx.Provider value={{ tables, refresh, last, rememberTable }}>{children}</MyTablesCtx.Provider>;
}

export const fmtStack = (t: { currency: Currency }, v: number) => (t.currency === "chips" ? fmtChips(v) : fmtUsd(v));

/** Which table is on screen right now, if any. */
function useHere() {
  const path = usePathname();
  return { path, here: path.startsWith("/table/") ? path.split("/")[2] : null, multi: path.startsWith("/multi") };
}

function TablesIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`w-[18px] h-[18px] ${className}`} fill="none" aria-hidden>
      <rect x="3" y="5" width="11" height="15" rx="2" stroke="currentColor" strokeWidth="2" transform="rotate(-10 8.5 12.5)" />
      <rect
        x="10"
        y="4"
        width="11"
        height="15"
        rx="2"
        fill="currentColor"
        fillOpacity=".25"
        stroke="currentColor"
        strokeWidth="2"
        transform="rotate(8 15.5 11.5)"
      />
    </svg>
  );
}

function Stack({ t }: { t: MyTable }) {
  return (
    <span className="text-gold flex items-center gap-1 font-semibold text-sm">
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
  const lastDef = last && !tables.some((t) => t.id === last) ? TABLES.find((t) => t.id === last) : null;
  if (!tables.length && !lastDef) return null;
  const turn = tables.some((t) => t.myTurn && t.id !== here);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Your tables"
        className={`relative flex items-center gap-1.5 h-[38px] rounded-xl border px-2.5 font-display ${
          turn ? "turn-glow border-gold" : "bg-panel2 border-line text-white hover:border-gold/60"
        }`}
      >
        <TablesIcon />
        <span className="max-md:hidden">{turn ? "Your turn" : "Tables"}</span>
        {tables.length > 0 && (
          <span className={`min-w-5 h-5 px-1 rounded-full text-xs grid place-items-center ${turn ? "bg-[#2a1a00] text-gold" : "bg-gold text-[#2a1a00]"}`}>
            {tables.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[290px] max-w-[calc(100vw-24px)] panel p-1.5 shadow-2xl z-50" onMouseLeave={() => setOpen(false)}>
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
              <span className="ml-auto rounded-md px-2 py-0.5 text-[11px] font-bold bg-win/15 text-win">↩ Back to table</span>
            </Link>
          )}
          <Link
            href="/multi"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 mt-1 px-2.5 py-2 rounded-lg border-t border-line text-[#c4b5fd] hover:bg-panel2 font-semibold text-sm"
          >
            ⊞ Play them all at once (multi-table)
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
        <span className="relative font-display text-gold">YOUR TURN</span>
        <span className="relative text-sm text-white">
          at <b>{t.name}</b>
          {left !== null && <span className="text-white/70"> · {left}s</span>}
        </span>
        <span className="relative btn btn-gold !py-1 !px-3 text-sm">Play →</span>
      </Link>
    </div>
  );
}

/** Lobby section: jump straight back into the tables you're at (or the one you just left). */
export function ContinuePlaying() {
  const { tables, last } = useMyTables();
  const lastDef = !tables.length && last ? TABLES.find((t) => t.id === last) : null;
  if (!tables.length && !lastDef) return null;
  return (
    <section className="mb-6">
      <div className="flex items-center gap-3 mb-3">
        <h2 className="font-display text-2xl">{tables.length ? "Continue playing" : "Back to your table"}</h2>
        {tables.length >= 2 && (
          <Link href="/multi" className="ml-auto text-sm font-semibold text-[#c4b5fd] hover:underline">
            ⊞ Play all {tables.length} at once →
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
              {t.myTurn ? "Your turn →" : "Rejoin →"}
            </span>
          </Link>
        ))}
        {lastDef && (
          <Link href={`/table/${lastDef.id}`} className="panel flex items-center gap-3 px-4 py-3 hover:border-[#3a3f58]">
            <div>
              <div className="font-display text-lg leading-tight">{lastDef.name}</div>
              <div className="text-xs text-muted">The table you were just at</div>
            </div>
            <span className="ml-auto btn btn-green !py-1.5 text-sm">↩ Rejoin</span>
          </Link>
        )}
      </div>
    </section>
  );
}
