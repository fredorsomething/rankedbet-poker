"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TABLES, fmtUsd, isFree } from "@/lib/config";
import { ChipsPair } from "./FreeChips";
import { useMyTables } from "./MyTables";
import PokerTable from "./PokerTable";
import { useApp } from "./Providers";

const EXTRA_KEY = "rb:multiExtra";

/** Every table you're seated at, side by side and fully playable, plus any you add to watch or join. */
export default function MultiTable() {
  const { authenticated, login } = useApp();
  const { tables } = useMyTables();
  const [extra, setExtra] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(localStorage.getItem(EXTRA_KEY) || "[]") as string[];
        setExtra(v.filter((id) => TABLES.some((x) => x.id === id)));
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const saveExtra = (v: string[]) => {
    setExtra(v);
    localStorage.setItem(EXTRA_KEY, JSON.stringify(v));
  };

  const seated = tables.map((t) => t.id);
  const ids = [...seated, ...extra.filter((id) => !seated.includes(id))];
  const defs = ids.map((id) => TABLES.find((t) => t.id === id)!).filter(Boolean);
  const addable = TABLES.filter((t) => !ids.includes(t.id));
  const turns = tables.filter((t) => t.myTurn).length;

  return (
    <div className="p-3 sm:p-5 max-lg:pb-20">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Link href="/" className="btn btn-dark !py-1.5 !px-3 text-sm">
          ← Lobby
        </Link>
        <div>
          <h1 className="font-display text-2xl leading-none">⊞ Multi-table</h1>
          <div className="text-muted text-xs mt-1">
            {defs.length ? `${defs.length} table${defs.length === 1 ? "" : "s"}` : "No tables yet"}
            {turns > 0 && <span className="text-gold font-semibold"> · your turn at {turns}</span>}
          </div>
        </div>
        <div className="ml-auto relative">
          <button className="btn btn-green !py-1.5 !px-3 text-sm" onClick={() => setPicking((v) => !v)} disabled={!addable.length}>
            + Add table
          </button>
          {picking && (
            <div
              className="absolute right-0 mt-2 w-72 panel p-1.5 shadow-2xl z-30 max-h-[60vh] overflow-y-auto no-scrollbar"
              onMouseLeave={() => setPicking(false)}
            >
              {addable.map((t) => (
                <button
                  key={t.id}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-panel2 text-left"
                  onClick={() => {
                    saveExtra([...extra, t.id]);
                    setPicking(false);
                  }}
                >
                  <span className="font-display">{t.name}</span>
                  <span className="text-xs text-muted">
                    {isFree(t) ? (
                      <ChipsPair a={t.sb} b={t.bb} />
                    ) : (
                      <>
                        {fmtUsd(t.sb)}/{fmtUsd(t.bb)}
                      </>
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!authenticated ? (
        <div className="panel p-10 text-center">
          <div className="font-display text-2xl mb-2">Play several tables at once</div>
          <p className="text-muted mb-5">Sign in, sit down at a few tables, and they all show up here side by side.</p>
          <button className="btn btn-violet text-lg" onClick={login}>
            Sign in
          </button>
        </div>
      ) : defs.length === 0 ? (
        <div className="panel p-10 text-center">
          <div className="font-display text-2xl mb-2">You&apos;re not at any tables</div>
          <p className="text-muted mb-5">Add tables here with “+ Add table” and take a seat, or sit down from the lobby. Every table you join shows up here.</p>
          <Link href="/" className="btn btn-green text-lg">
            Go to the lobby
          </Link>
        </div>
      ) : (
        <div className={`grid gap-4 ${defs.length > 1 ? "xl:grid-cols-2" : "max-w-[1100px] mx-auto"}`}>
          {defs.map((d) => (
            <PokerTable key={d.id} def={d} compact onClose={seated.includes(d.id) ? undefined : () => saveExtra(extra.filter((x) => x !== d.id))} />
          ))}
        </div>
      )}
    </div>
  );
}
