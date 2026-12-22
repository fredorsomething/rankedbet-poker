"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { EXPLORER_ADDR, TABLES, fmtAmt, fmtUsd, isFree } from "@/lib/config";
import { PlayingCard } from "./ui";
import { IconCircleCheck, IconCircleX, IconShieldCheck } from "@tabler/icons-react";

type Hand = {
  hand_no: number;
  seed: string;
  seed_hash: string;
  board: string[];
  pot: number;
  created_at: string;
  winners: { username: string; won: number; hand: string | null }[] | null;
};
type Reserves = { escrow: string; signer: string; usdc: number; sol: number; inPlay: number; owed: number; liabilities: number };

const RANKS = "23456789TJQKA";
const SUITS = "shdc";

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return new Uint8Array(buf);
}
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Same algorithm as the server (src/lib/poker/cards.ts). */
async function deckFromSeed(seed: string) {
  const deck: string[] = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  let counter = 0;
  const rand = async (max: number) => {
    const limit = Math.floor(2 ** 48 / max) * max;
    for (;;) {
      const h = await sha256(`${seed}:${counter++}`);
      const n = h[0] * 2 ** 40 + h[1] * 2 ** 32 + h[2] * 2 ** 24 + h[3] * 2 ** 16 + h[4] * 2 ** 8 + h[5];
      if (n < limit) return n % max;
    }
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = await rand(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export default function Fairness() {
  const params = useSearchParams();
  const [table, setTable] = useState(params.get("table") || TABLES.find((t) => !isFree(t))!.id);
  const [hands, setHands] = useState<Hand[] | null>(null);
  const [res, setRes] = useState<Reserves | null>(null);
  const [verify, setVerify] = useState<Record<number, { ok: boolean; deck: string[] }>>({});

  useEffect(() => {
    fetch(`/api/tables/${table}/hands`)
      .then((r) => r.json())
      .then((j) => setHands(j.hands ?? []));
  }, [table]);
  useEffect(() => {
    fetch("/api/reserves")
      .then((r) => r.json())
      .then((j) => !j.error && setRes(j));
  }, []);

  async function check(h: Hand) {
    const ok = hex(await sha256(h.seed)) === h.seed_hash;
    setVerify((v) => ({ ...v, [h.hand_no]: { ok, deck: [] } }));
    const deck = await deckFromSeed(h.seed);
    setVerify((v) => ({ ...v, [h.hand_no]: { ok, deck } }));
  }

  const solvent = res ? res.usdc >= res.liabilities : null;

  return (
    <div className="p-4 sm:p-6 max-w-[1000px] mx-auto space-y-5">
      <div>
        <h1 className="font-display text-4xl flex items-center gap-3">
          <IconShieldCheck size={36} stroke={1.8} className="text-win shrink-0" /> Provably fair &amp; fully backed
        </h1>
        <p className="text-muted">
          Every deck is committed before the hand and revealed after. Every chip at every table is backed 1:1 by USDC in an on-chain escrow you can inspect.
        </p>
      </div>

      <div className="panel p-5">
        <div className="font-display text-xl mb-3">Proof of reserves</div>
        {res ? (
          <div className="grid sm:grid-cols-4 gap-3">
            <Box label="Escrow USDC" value={fmtUsd(res.usdc)} />
            <Box label="Chips in play" value={fmtUsd(res.inPlay)} />
            <Box label="Pending cash-outs" value={fmtUsd(res.owed)} />
            <Box label="Status" value={solvent ? "Fully backed" : "Check escrow"} color={solvent ? "text-win" : "text-red-400"} />
            <div className="sm:col-span-4 text-sm text-muted">
              Escrow:{" "}
              <a className="font-mono text-gold break-all hover:underline" href={EXPLORER_ADDR(res.escrow)} target="_blank" rel="noreferrer">
                {res.escrow}
              </a>{" "}
              · fee balance {(res.sol / 1e9).toFixed(4)} SOL
            </div>
          </div>
        ) : (
          <div className="text-muted">Loading…</div>
        )}
      </div>

      <div className="panel p-5 text-sm text-[#c4c7dc] space-y-2">
        <div className="font-display text-xl text-white">How it works</div>
        <p>
          1. Before each hand the server picks a random 256-bit <b>seed</b> and shows you <code className="text-gold">sha256(seed)</code> at the table.
        </p>
        <p>
          2. The deck is derived from the seed with a Fisher–Yates shuffle, where random number <i>j</i> is the first 6 bytes of{" "}
          <code className="text-gold">sha256(seed + &quot;:&quot; + j)</code>.
        </p>
        <p>3. After the hand the seed is revealed. Hash it yourself: if it matches the commitment, the deck could not have been changed mid-hand.</p>
      </div>

      <div className="panel p-5">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="font-display text-xl">Recent hands</div>
          <select
            className="input !w-auto !py-1.5 ml-auto"
            value={table}
            onChange={(e) => {
              setHands(null);
              setTable(e.target.value);
            }}
          >
            {TABLES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="divide-y divide-line">
          {hands?.map((h) => (
            <div key={h.hand_no} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="font-display w-16">#{h.hand_no}</div>
                <div className="flex gap-1">
                  {h.board.map((c, i) => (
                    <PlayingCard key={i} card={c} size="sm" />
                  ))}
                </div>
                <div className="text-sm flex-1 min-w-[160px]">
                  {h.winners?.map((w) => (
                    <div key={w.username}>
                      <b>{w.username}</b> won {fmtAmt(Number(w.won), TABLES.find((t) => t.id === table)?.currency)}
                      {TABLES.find((t) => t.id === table)?.currency === "chips" ? " chips" : ""} {w.hand && <span className="text-muted">· {w.hand}</span>}
                    </div>
                  ))}
                </div>
                <button className="chip-btn" onClick={() => check(h)}>
                  Verify
                </button>
              </div>
              {verify[h.hand_no] && (
                <div className="mt-2 text-xs font-mono break-all bg-black/30 rounded-lg p-2.5 space-y-1">
                  <div>seed: {h.seed}</div>
                  <div>commitment: {h.seed_hash}</div>
                  <div className={verify[h.hand_no].ok ? "text-win" : "text-red-400"}>
                    <span className="inline-flex items-center gap-1.5">
                      {verify[h.hand_no].ok ? <IconCircleCheck size={15} /> : <IconCircleX size={15} />}
                      {verify[h.hand_no].ok ? "sha256(seed) matches the commitment" : "mismatch"}
                    </span>
                  </div>
                  {verify[h.hand_no].deck.length > 0 && <div className="text-muted">deck: {verify[h.hand_no].deck.join(" ")}</div>}
                </div>
              )}
            </div>
          ))}
          {hands && hands.length === 0 && <div className="text-muted py-4">No hands played at this table yet.</div>}
          {!hands && <div className="text-muted py-4">Loading…</div>}
        </div>
      </div>
    </div>
  );
}

function Box({ label, value, color = "text-white" }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-black/30 border border-line rounded-xl px-4 py-3">
      <div className={`font-display text-xl ${color}`}>{value}</div>
      <div className="text-xs text-muted font-semibold uppercase">{label}</div>
    </div>
  );
}
