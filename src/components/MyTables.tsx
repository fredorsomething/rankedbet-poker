"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { TABLES, fmtChips, fmtUsd, type Currency } from "@/lib/config";
import { ChipIcon } from "./FreeChips";
import { useApp } from "./Providers";
import { usePoll } from "./ui";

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

/**
 * "Rejoin" dock: every table you're seated at (except the one on screen), flashing when it's your
 * turn, plus a link to the multi-table view. With no seats, offers the table you were just at.
 */
export function TableDock() {
  const { tables, last } = useMyTables();
  const path = usePathname();
  if (path.startsWith("/multi")) return null;
  const here = path.startsWith("/table/") ? path.split("/")[2] : null;
  return <DockView tables={tables} last={last} here={here} />;
}

export function DockView({ tables, last, here }: { tables: MyTable[]; last: string | null; here: string | null }) {
  const others = tables.filter((t) => t.id !== here && t.status !== "reserved");
  const lastDef = !tables.length && last && last !== here ? TABLES.find((t) => t.id === last) : null;
  if (!others.length && !lastDef) return null;

  return (
    <div className="sticky top-[94px] z-30 border-b border-line bg-[#0e0f18]/95 backdrop-blur">
      <div className="flex items-center gap-2 px-3 sm:px-5 py-1.5 overflow-x-auto no-scrollbar">
        <span className="text-[11px] font-bold uppercase tracking-wide text-muted shrink-0">{others.length ? "Your tables" : "Last table"}</span>
        {others.map((t) => (
          <Link
            key={t.id}
            href={`/table/${t.id}`}
            className={`shrink-0 flex items-center gap-2 rounded-xl border pl-2.5 pr-1 py-1 text-sm ${
              t.myTurn ? "border-gold bg-gold/10 turn-ring" : "border-line bg-panel2 hover:border-[#3a3f58]"
            }`}
          >
            <span className="font-display">{t.name}</span>
            <span className="text-gold flex items-center gap-1 font-semibold">
              {t.currency === "chips" && <ChipIcon />}
              {fmtStack(t, t.stack)}
            </span>
            <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${t.myTurn ? "bg-gold text-[#2a1a00]" : "bg-win/15 text-win"}`}>
              {t.myTurn ? "YOUR TURN" : t.status === "sitout" ? "Sitting out · Rejoin" : "Rejoin"}
            </span>
          </Link>
        ))}
        {lastDef && (
          <Link
            href={`/table/${lastDef.id}`}
            className="shrink-0 flex items-center gap-2 rounded-xl border border-line bg-panel2 px-2.5 py-1 text-sm hover:border-[#3a3f58]"
          >
            <span className="font-display">{lastDef.name}</span>
            <span className="rounded-lg px-2 py-0.5 text-xs font-bold bg-win/15 text-win">↩ Rejoin</span>
          </Link>
        )}
        {tables.length >= 2 && (
          <Link
            href="/multi"
            className="shrink-0 ml-auto rounded-xl border border-violet/50 bg-violet/15 text-[#c4b5fd] px-2.5 py-1 text-sm font-semibold hover:bg-violet/25"
          >
            ⊞ Multi-table · {tables.length}
          </Link>
        )}
      </div>
    </div>
  );
}
