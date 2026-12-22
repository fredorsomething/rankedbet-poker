"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtUsd } from "@/lib/config";
import { Chips } from "@/components/FreeChips";
import { Usdc } from "@/components/Usdc";
import { LevelShield, PlayerName, usePoll } from "@/components/ui";
import { Avatar, Place } from "@/components/icons";

type Row = {
  username: string;
  avatar: string;
  level: number;
  xp: number;
  netProfit: number;
  totalWon: number;
  usdc?: number;
  chips?: number;
  biggestPot: number;
  handsWon: number;
  handsPlayed: number;
  badges: string[];
  owner: boolean;
};

const TABS = [
  { k: "won", l: "Total Won", val: (r: Row) => fmtUsd(r.totalWon) },
  { k: "profit", l: "Profit", val: (r: Row) => fmtUsd(r.netProfit, { sign: true }) },
  { k: "xp", l: "Level", val: (r: Row) => `${r.xp.toLocaleString()} XP` },
  { k: "wins", l: "Hands Won", val: (r: Row) => r.handsWon.toLocaleString() },
  { k: "usdc", l: "USDC Balance", val: (r: Row) => <Usdc v={r.usdc ?? 0} /> },
  { k: "chips", l: "Free Chips", val: (r: Row) => <Chips v={r.chips ?? 0} /> },
] as const;

/** Boards that rank real money: amounts are green, losses red. */
const CASH: string[] = ["won", "profit", "usdc"];

export default function Leaderboard() {
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("won");
  const [rows, setRows] = useState<Row[] | null>(null);
  usePoll(
    async () => {
      const r = await fetch(`/api/leaderboard?by=${tab}`, { cache: "no-store" }).then((x) => x.json());
      setRows(r.rows ?? []);
    },
    15000,
    [tab],
  );
  const t = TABS.find((x) => x.k === tab)!;

  return (
    <div className="p-4 sm:p-6 max-w-[900px] mx-auto">
      <h1 className="font-display text-2xl mb-4">Leaderboard</h1>
      <div className="flex gap-1 mb-3 overflow-x-auto no-scrollbar">
        {TABS.map((x) => (
          <button
            key={x.k}
            onClick={() => {
              setTab(x.k);
              setRows(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap ${tab === x.k ? "bg-white/10 text-white" : "text-muted hover:text-white"}`}
          >
            {x.l}
          </button>
        ))}
      </div>
      <div className="flex justify-end -mt-1 mb-1.5 pr-1 text-[12px] font-bold tracking-tight text-white/25 select-none">rankedbet.com</div>
      <div className="panel divide-y divide-line">
        {rows?.map((r, i) => (
          <div key={r.username} className="flex items-center gap-3 px-4 py-3">
            <div className="w-8 flex justify-center font-display text-lg text-muted">
              <Place i={i} />
            </div>
            <div className="w-10 h-10 rounded-xl bg-panel2 border border-line flex items-center justify-center">
              <Avatar a={r.avatar} size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <PlayerName username={r.username} level={r.level} owner={r.owner} badges={r.badges} />
              <div className="text-xs text-muted">{r.handsPlayed.toLocaleString()} hands</div>
            </div>
            <span className="max-sm:hidden">
              <LevelShield level={r.level} owner={r.owner} />
            </span>
            <div
              className={`font-display text-lg shrink-0 sm:w-32 text-right ${tab === "profit" && r.netProfit < 0 ? "text-red-400" : CASH.includes(tab) ? "text-win" : "text-white"}`}
            >
              {t.val(r)}
            </div>
          </div>
        ))}
        {rows && rows.length === 0 && (
          <div className="p-8 text-center text-muted">
            Nobody here yet.{" "}
            <Link href="/" className="text-gold">
              Be the first
            </Link>
          </div>
        )}
        {!rows && <div className="p-8 text-center text-muted">Loading…</div>}
      </div>
    </div>
  );
}
