"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { EXPLORER_ADDR, TABLES, fmtAmt, fmtUsd, isFree } from "@/lib/config";
import type { Proof } from "@/lib/poker/fair";
import { checkHand, type Check } from "@/lib/poker/fairCheck";
import { seenHand } from "@/lib/shuffleClient";
import { useApp } from "./Providers";
import { PlayingCard } from "./ui";
import { IconCircleCheck, IconCircleX, IconInfoCircle, IconShieldCheck } from "@tabler/icons-react";

type Hand = {
  hand_no: number;
  seed_hash: string;
  checkable: boolean;
  board: string[];
  pot: number;
  created_at: string;
  winners: { username: string; won: number; hand: string | null }[] | null;
};
type Reserves = { escrow: string; signer: string; usdc: number; sol: number; inPlay: number; owed: number; liabilities: number };

export default function Fairness() {
  const params = useSearchParams();
  const [table, setTable] = useState(params.get("table") || TABLES.find((t) => !isFree(t))!.id);
  const [hands, setHands] = useState<Hand[] | null>(null);
  const [res, setRes] = useState<Reserves | null>(null);
  const { api, authenticated } = useApp();
  const [verify, setVerify] = useState<Record<string, Result>>({});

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
    const k = `${table}:${h.hand_no}`;
    const put = (r: Result) => setVerify((v) => ({ ...v, [k]: r }));
    put({ state: "busy" });
    try {
      // signed in, this also opens your own cards from the hand
      const { proof } = await api<{ proof: Proof }>(`/api/tables/${table}/hands?hand=${h.hand_no}`);
      put({ state: "done", checks: await checkHand(proof, h.seed_hash, h.board, seenHand(table, h.hand_no)), proof });
    } catch (e) {
      put({ state: "error", msg: (e as Error).message });
    }
  }

  const solvent = res ? res.usdc >= res.liabilities : null;

  return (
    <div className="p-4 sm:p-6 max-w-[900px] mx-auto space-y-4">
      <h1 className="font-display text-2xl flex items-center gap-2">
        <IconShieldCheck size={26} stroke={1.8} className="text-win shrink-0" /> Fairness
      </h1>

      <div className="panel p-5">
        <div className="font-display text-base mb-3">Reserves</div>
        {res ? (
          <div className="grid sm:grid-cols-4 gap-3">
            <Box label="Escrow USDC" value={fmtUsd(res.usdc)} color="text-win" />
            <Box label="Chips in play" value={fmtUsd(res.inPlay)} color="text-win" />
            <Box label="Pending cash-outs" value={fmtUsd(res.owed)} color="text-win" />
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

      <div className="panel p-5 text-sm text-[#c4c7dc]">
        <div className="font-display text-base text-white mb-1.5">Shuffle</div>
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>Before each hand all 52 cards are sealed one by one, and a fingerprint of the sealed deck is published.</li>
          <li>Each player&apos;s browser has already sealed a random number. Once the list is published, the browsers open them.</li>
          <li>Those numbers decide which sealed cards are dealt, so neither we nor any player can pick the cards.</li>
          <li>Afterwards only the cards that were shown are unsealed. Folded cards stay private.</li>
        </ol>
      </div>

      <div className="panel p-5 text-sm text-[#c4c7dc]">
        <div className="font-display text-base text-white mb-1.5">Blackjack and Cases</div>
        <p>
          Before each round we lock in a secret seed and show its hash. Your browser then adds its own random number, and the two together decide the cards or
          the prize. Our seed is revealed when the round ends. Click any of your last rounds on the game&apos;s page to check it.
        </p>
      </div>

      <div className="panel p-5">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="font-display text-base">Recent hands</div>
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
                      <b>{w.username}</b> won{" "}
                      <span className={`font-semibold ${TABLES.find((t) => t.id === table)?.currency === "chips" ? "text-gold" : "text-win"}`}>
                        {fmtAmt(Number(w.won), TABLES.find((t) => t.id === table)?.currency)}
                        {TABLES.find((t) => t.id === table)?.currency === "chips" ? " chips" : ""}
                      </span>{" "}
                      {w.hand && <span className="text-muted">· {w.hand}</span>}
                    </div>
                  ))}
                </div>
                {h.checkable ? (
                  <button className="chip-btn" disabled={verify[`${table}:${h.hand_no}`]?.state === "busy"} onClick={() => check(h)}>
                    Verify
                  </button>
                ) : (
                  <span className="text-xs text-muted" title="Played before the new shuffle. Its seed is hidden to protect folded cards.">
                    Old shuffle
                  </span>
                )}
              </div>
              <VerifyResult r={verify[`${table}:${h.hand_no}`]} signedIn={authenticated} />
            </div>
          ))}
          {hands && hands.length === 0 && <div className="text-muted py-4">No hands played at this table yet.</div>}
          {!hands && <div className="text-muted py-4">Loading…</div>}
        </div>
      </div>
    </div>
  );
}

type Result = { state: "busy" } | { state: "error"; msg: string } | { state: "done"; checks: Check[]; proof: Proof };

function VerifyResult({ r, signedIn }: { r?: Result; signedIn: boolean }) {
  if (!r) return null;
  if (r.state === "busy") return <div className="mt-2 text-xs text-muted">Checking…</div>;
  if (r.state === "error") return <div className="mt-2 text-xs text-red-400">{r.msg}</div>;
  const bad = r.checks.some((c) => c.ok === false);
  const hands = r.proof.dealt.map((name) => ({ name, cards: r.proof.cards.filter((c) => c.at === "hand" && c.name === name) })).filter((x) => x.cards.length);
  return (
    <div className="mt-2 text-xs bg-black/30 rounded-lg p-3 space-y-2">
      <div className={`font-semibold text-sm ${bad ? "text-red-400" : "text-win"}`}>{bad ? "This hand failed a check" : "This hand checks out"}</div>
      <ul className="space-y-1">
        {r.checks.map((c) => (
          <li key={c.text} className="flex items-start gap-1.5">
            {c.ok === null ? (
              <IconInfoCircle size={15} className="shrink-0 text-muted" />
            ) : c.ok ? (
              <IconCircleCheck size={15} className="shrink-0 text-win" />
            ) : (
              <IconCircleX size={15} className="shrink-0 text-red-400" />
            )}
            <span className={c.ok === null ? "text-muted" : ""}>{c.text}</span>
          </li>
        ))}
      </ul>
      {hands.map((x) => (
        <div key={x.name} className="flex items-center gap-1.5">
          <span className="font-semibold">{x.name}</span>
          {x.cards.map((c) => (
            <PlayingCard key={c.card} card={c.card} size="sm" />
          ))}
        </div>
      ))}
      <div className="font-mono break-all text-muted">fingerprint: {r.proof.root}</div>
      {!signedIn && <div className="text-muted">Sign in to include your own cards.</div>}
    </div>
  );
}

function Box({ label, value, color = "text-white" }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-black/20 rounded-lg px-3 py-2.5">
      <div className={`font-semibold text-lg ${color}`}>{value}</div>
      <div className="text-[11px] text-muted uppercase tracking-wide">{label}</div>
    </div>
  );
}
