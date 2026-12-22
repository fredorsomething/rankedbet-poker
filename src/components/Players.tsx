"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtUsd } from "@/lib/config";
import { LevelShield, PlayerName, Watermark } from "./ui";
import { IconArrowRight, IconChartLine, IconSearch } from "@tabler/icons-react";
import { Avatar, Place } from "./icons";

type Row = {
  username: string;
  avatar: string;
  level: number;
  netProfit: number;
  handsPlayed: number;
  badges: string[];
  rep: number;
  joined: string;
  owner: boolean;
};

const LETTERS = ["all", ..."abcdefghijklmnopqrstuvwxyz".split(""), "#"];

/** A–Z directory of every player with search, beside the all-time P&L leaderboard (USDC tables only). */
export default function Players() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState(""); // debounced
  const [letter, setLetter] = useState("all");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [top, setTop] = useState<Row[] | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const url = (after?: string) => {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (letter !== "all") p.set("letter", letter);
    if (after) p.set("after", after);
    return `/api/players?${p}`;
  };

  useEffect(() => {
    let live = true;
    fetch(url(), { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        setRows(j.rows ?? []);
        setTotal(j.total ?? 0);
        setMore(!!j.more);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, letter]);

  useEffect(() => {
    fetch("/api/players?top=pnl", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setTop(j.rows ?? []));
  }, []);

  async function loadMore() {
    if (!rows?.length) return;
    setLoadingMore(true);
    try {
      const j = await fetch(url(rows[rows.length - 1].username), { cache: "no-store" }).then((r) => r.json());
      setRows((r) => [...(r ?? []), ...(j.rows ?? [])]);
      setMore(!!j.more);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1100px] mx-auto">
      <h1 className="font-display text-2xl mb-4">Players</h1>

      <div className="grid lg:grid-cols-[1fr_380px] gap-5 items-start">
        {/* directory */}
        <div>
          <div className="relative mb-3">
            <IconSearch size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input !pl-10"
              placeholder="Search players…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setRows(null);
              }}
              aria-label="Search players"
            />
          </div>
          <div className="flex flex-wrap gap-1 mb-3">
            {LETTERS.map((l) => (
              <button
                key={l}
                onClick={() => {
                  setLetter(l);
                  setRows(null);
                }}
                className={`min-w-7 h-7 px-1.5 rounded-md text-[13px] font-medium uppercase ${
                  letter === l ? "bg-white/10 text-white" : "text-muted hover:text-white"
                }`}
              >
                {l === "all" ? "All" : l}
              </button>
            ))}
          </div>
          <div className="text-xs text-muted mb-2">
            {rows ? `${total.toLocaleString()} player${total === 1 ? "" : "s"}` : "Loading…"}
            {query && ` matching “${query}”`}
            {letter !== "all" && ` starting with ${letter === "#" ? "a number or _" : letter.toUpperCase()}`}
          </div>
          <div className="panel divide-y divide-line">
            {rows?.map((r, i) => {
              const group = (u: string) => (/[A-Z]/i.test(u[0]) ? u[0].toUpperCase() : "#");
              const first = group(r.username);
              const prev = i > 0 ? group(rows[i - 1].username) : null;
              return (
                <div key={r.username}>
                  {letter === "all" && !query && first !== prev && <div className="px-4 pt-3 pb-1 font-display text-gold text-lg bg-black/10">{first}</div>}
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <div className="w-10 h-10 rounded-xl bg-panel2 border border-line flex items-center justify-center shrink-0">
                      <Avatar a={r.avatar} size={22} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <PlayerName username={r.username} level={r.level} owner={r.owner} badges={r.badges} />
                      <div className="text-xs text-muted">
                        {r.handsPlayed.toLocaleString()} hands ·{" "}
                        <span className={r.rep > 0 ? "text-win" : r.rep < 0 ? "text-red-400" : ""}>{r.rep > 0 ? `+${r.rep}` : r.rep} rep</span> · joined{" "}
                        {new Date(r.joined).toLocaleDateString()}
                      </div>
                    </div>
                    <div className={`font-display text-right hidden sm:block ${r.netProfit > 0 ? "text-win" : r.netProfit < 0 ? "text-lose" : "text-muted"}`}>
                      {fmtUsd(r.netProfit, { sign: true })}
                      <div className="text-[10px] text-muted font-sans font-semibold uppercase">P&amp;L</div>
                    </div>
                    <LevelShield level={r.level} owner={r.owner} />
                  </div>
                </div>
              );
            })}
            {rows && rows.length === 0 && <div className="p-8 text-center text-muted">No players found.</div>}
            {!rows && <div className="p-8 text-center text-muted">Loading…</div>}
          </div>
          {more && (
            <button className="btn btn-dark w-full mt-3" disabled={loadingMore} onClick={loadMore}>
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          )}
        </div>

        {/* P&L leaderboard */}
        <div className="panel lg:sticky lg:top-[110px] relative">
          <Watermark className="right-4 top-4 text-[12px] text-white/25" />
          <div className="px-4 pt-4 pb-2">
            <div className="font-display text-base flex items-center gap-2">
              <IconChartLine size={18} className="text-win" /> Top P&amp;L
            </div>
            <div className="text-xs text-muted">All-time, USDC tables</div>
          </div>
          <div className="divide-y divide-line">
            {top?.map((r, i) => (
              <div key={r.username} className={`flex items-center gap-2.5 px-4 py-2 ${i < 3 ? "bg-gold/[.04]" : ""}`}>
                <div className="w-7 flex justify-center font-display text-muted">
                  <Place i={i} size={20} />
                </div>
                <Avatar a={r.avatar} size={20} />
                <div className="flex-1 min-w-0">
                  <PlayerName username={r.username} level={r.level} owner={r.owner} />
                  <div className="text-[11px] text-muted">{r.handsPlayed.toLocaleString()} hands</div>
                </div>
                <div className={`font-display ${r.netProfit > 0 ? "text-win" : r.netProfit < 0 ? "text-lose" : "text-muted"}`}>
                  {fmtUsd(r.netProfit, { sign: true })}
                </div>
              </div>
            ))}
            {top && top.length === 0 && <div className="p-6 text-center text-sm text-muted">No hands played at USDC tables yet.</div>}
            {!top && <div className="p-6 text-center text-sm text-muted">Loading…</div>}
          </div>
          <div className="px-4 py-3 text-xs">
            <Link href="/leaderboard" className="text-gold hover:underline">
              More leaderboards <IconArrowRight size={15} className="inline align-[-2px]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
