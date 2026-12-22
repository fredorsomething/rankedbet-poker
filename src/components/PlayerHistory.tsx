"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtAmt, type Currency } from "@/lib/config";
import { useApp } from "./Providers";
import PnlChart, { type PnlPoint } from "./PnlChart";
import { SuitIcon } from "./icons";
import { IconExternalLink } from "@tabler/icons-react";

type HandRow = {
  id: number;
  table: string;
  tableName: string;
  handNo: number;
  seedHash: string;
  board: string[];
  pot: number;
  players: number;
  net: number;
  won: boolean;
  handName: string | null;
  hole: string[] | null;
  shown: boolean;
  folded: boolean;
  at: string;
};
type Data = {
  stats: { hands: number; avgPot: number; bestWin: number; worstLoss: number; net: number };
  series: PnlPoint[];
  hands: HandRow[];
};

const RANGES = [
  { key: "100", label: "Last 100", n: 100 },
  { key: "500", label: "Last 500", n: 500 },
  { key: "all", label: "All", n: Infinity },
] as const;

const RED_SUITS = new Set(["h", "d"]);

/** P&L chart, extra stats and recent hand history for a player profile. */
export default function PlayerHistory({ username }: { username: string }) {
  const { api, me } = useApp();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("all");
  const [mode, setMode] = useState<"usdc" | "free">("usdc");
  const cur: Currency = mode === "free" ? "chips" : "usdc";
  const f = (v: number, sign = false) => `${fmtAmt(v, cur, { sign })}${cur === "chips" ? " chips" : ""}`;

  useEffect(() => {
    let live = true;
    // signed in, so your own profile also gets the hole cards you didn't show
    api<Data>(`/api/users/${encodeURIComponent(username)}/hands${mode === "free" ? "?mode=free" : ""}`)
      .then((j) => live && setData(j))
      .catch((e) => live && setErr((e as Error).message || "Could not load hands"));
    return () => {
      live = false;
    };
  }, [username, api, me?.username, mode]);

  if (err) return <div className="panel p-5 text-muted text-sm">{err}</div>;
  if (!data) return <div className="panel p-5 text-muted text-sm">Loading hand history…</div>;

  const n = RANGES.find((r) => r.key === range)!.n;
  const pts = data.series.slice(-n);
  const windowNet = pts.length ? pts[pts.length - 1].cum - (pts[0].cum - pts[0].net) : 0;
  const capped = data.stats.hands > data.series.length;

  return (
    <>
      <div className="panel p-5">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <div>
            <div className="font-display text-base">Profit &amp; loss</div>
            <div className="text-xs text-muted">
              {pts.length > 0 && (
                <>
                  {range === "all" ? "shown" : RANGES.find((r) => r.key === range)!.label.toLowerCase()}:{" "}
                  <span className={windowNet >= 0 ? "text-win" : "text-lose"}>{f(windowNet, true)}</span>
                </>
              )}
              {capped && range === "all" && ` · latest ${data.series.length.toLocaleString()} hands`}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="flex gap-1 rounded-xl bg-panel2 border border-line p-1">
              {(
                [
                  ["usdc", "USDC"],
                  ["free", "Free chips"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => {
                    if (k === mode) return;
                    setData(null);
                    setMode(k);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${mode === k ? "bg-violet text-white" : "text-muted hover:text-white"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="flex gap-1 rounded-xl bg-panel2 border border-line p-1">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  onClick={() => setRange(r.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${range === r.key ? "bg-gold text-[#2a1a00]" : "text-muted hover:text-white"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <PnlChart points={pts} currency={cur} />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
          <Mini label="Avg pot" value={f(data.stats.avgPot)} color={cur === "usdc" ? "text-win" : undefined} />
          <Mini label="Best hand" value={f(data.stats.bestWin, true)} color="text-win" />
          <Mini label="Worst hand" value={f(data.stats.worstLoss, true)} color="text-lose" />
          <Mini label="Hand P&L" value={f(data.stats.net, true)} color={data.stats.net >= 0 ? "text-win" : "text-lose"} />
        </div>
      </div>

      <div className="panel p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-3 mb-2">
          <div className="font-display text-base">Recent hands</div>
          <span className="text-[12px] font-bold tracking-tight text-white/25 select-none">rankedbet.com</span>
        </div>
        {data.hands.length === 0 ? (
          <div className="text-sm text-muted py-6 text-center">No hands played yet.</div>
        ) : (
          <div className="overflow-x-auto no-scrollbar -mx-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted uppercase">
                  <th className="font-semibold px-2 py-2 hidden sm:table-cell">When</th>
                  <th className="font-semibold px-2 py-2">Table</th>
                  <th className="font-semibold px-2 py-2">Hand</th>
                  <th className="font-semibold px-2 py-2 hidden md:table-cell">Board</th>
                  <th className="font-semibold px-2 py-2 text-right hidden sm:table-cell">Pot</th>
                  <th className="font-semibold px-2 py-2 text-right">Result</th>
                  <th className="font-semibold px-2 py-2 text-right">Shuffle</th>
                </tr>
              </thead>
              <tbody>
                {data.hands.map((h) => (
                  <tr key={h.id} className="border-t border-line/70">
                    <td className="px-2 py-2.5 text-muted whitespace-nowrap hidden sm:table-cell">{ago(h.at)}</td>
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <Link href={`/table/${h.table}`} className="hover:text-gold">
                        {h.tableName}
                      </Link>
                      <span className="text-muted text-xs ml-1.5">
                        #{h.handNo} · {h.players}p
                      </span>
                      <div className="text-xs text-muted sm:hidden">
                        {ago(h.at)} · pot <span className={cur === "usdc" ? "text-win" : ""}>{f(h.pot)}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      {h.hole?.length ? (
                        <div
                          className="flex gap-1"
                          title={h.shown ? "Shown at showdown" : h.folded ? "Folded, only you can see these" : "Not shown, only you can see these"}
                        >
                          {h.hole.map((c) => (
                            <MiniCard key={c} card={c} dim={!h.shown} />
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted">{h.folded ? "Folded" : "Hidden"}</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 hidden md:table-cell">
                      {h.board.length ? (
                        <div className="flex gap-1">
                          {h.board.map((c) => (
                            <MiniCard key={c} card={c} />
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted">Preflop</span>
                      )}
                    </td>
                    <td className={`px-2 py-2.5 text-right whitespace-nowrap hidden sm:table-cell ${cur === "usdc" ? "text-win" : ""}`}>{f(h.pot)}</td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap">
                      <div className={`font-semibold ${h.net > 0 ? "text-win" : h.net < 0 ? "text-lose" : "text-muted"}`}>
                        {h.won ? "Won " : h.net < 0 ? "Lost " : ""}
                        {f(h.net, true)}
                      </div>
                      {h.handName && <div className="text-xs text-muted">{h.handName}</div>}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap">
                      <Link href={`/fairness?table=${h.table}`} className="text-xs text-muted hover:text-gold" title={`Deck fingerprint ${h.seedHash}`}>
                        Verify <IconExternalLink size={12} className="inline align-[-2px]" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function MiniCard({ card, dim = false }: { card: string; dim?: boolean }) {
  const red = RED_SUITS.has(card[1]);
  return (
    <span
      className={`inline-flex items-center justify-center w-7 h-8 rounded-md bg-white text-xs font-display leading-none ${red ? "text-red-600" : "text-gray-900"} ${dim ? "opacity-60" : ""}`}
    >
      {card[0] === "T" ? "10" : card[0]}
      <SuitIcon suit={card[1]} />
    </span>
  );
}

function Mini({ label, value, color = "text-white" }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl bg-panel2 border border-line px-3 py-2">
      <div className={`font-display text-lg ${color}`}>{value}</div>
      <div className="text-[11px] text-muted font-semibold uppercase">{label}</div>
    </div>
  );
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}
