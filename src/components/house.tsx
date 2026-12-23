"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CHIP, fmtChips } from "@/lib/config";
import { bjStaked, total } from "@/lib/house/blackjack";
import { TIERS, caseById } from "@/lib/house/cases";
import { checkRound } from "@/lib/house/check";
import type { HouseGame, HouseRound, houseState } from "@/lib/house/rounds";
import { toHex } from "@/lib/poker/fairCheck";
import { useApp } from "./Providers";
import { ChipIcon, Chips } from "./FreeChips";
import { Modal } from "./ui";
import { IconCircleCheck, IconCircleX, IconShieldCheck } from "@tabler/icons-react";

type HouseState = Awaited<ReturnType<typeof houseState>>;
type Sent = { hash: string; clientSeed: string };

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Loads a house game for the signed-in player and starts rounds with this browser's own random number. */
export function useHouse(game: HouseGame) {
  const { api, me } = useApp();
  const uid = me?.id;
  const [state, setState] = useState<HouseState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef(new Map<string, Sent>());

  const load = useCallback(async () => {
    if (!uid) return null;
    try {
      const s = await api<HouseState>(`/api/house?game=${game}`);
      setState(s);
      setError(null);
      return s;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, [api, game, uid]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  /** Sends a bet. The server's seed is already fixed (we hold its hash) when our number is picked here. */
  const start = async <T extends { hash: string }>(path: string, json: object): Promise<T & { sent: Sent }> => {
    if (!state) throw new Error("Still loading, try again");
    const mine = { hash: state.hash, clientSeed: toHex(crypto.getRandomValues(new Uint8Array(32))) };
    try {
      const r = await api<T>(path, { method: "POST", json: { ...json, ...mine } });
      setState((s) => s && { ...s, hash: r.hash });
      return { ...r, sent: mine };
    } catch (e) {
      await load(); // the round may have been played in another tab, or the reply was lost
      throw e;
    }
  };
  const remember = (id: string, s: Sent) => sent.current.set(id, s);
  const add = (r: HouseRound) => setState((s) => s && { ...s, recent: [r, ...s.recent.filter((x) => x.id !== r.id)].slice(0, 10) });
  return { state, error, load, start, remember, add, sentFor: (id: string) => sent.current.get(id) };
}

/** Stake and payout of the last rounds. Each opens its fairness check. */
export function RecentRounds({ rounds, sentFor }: { rounds: HouseRound[]; sentFor: (id: string) => Sent | undefined }) {
  const [open, setOpen] = useState<HouseRound | null>(null);
  if (!rounds.length) return null;
  return (
    <div className="mt-4">
      <div className="text-xs uppercase tracking-wide text-muted mb-2">Your last rounds</div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {rounds.map((r) => {
          const net = r.payout - r.bet;
          return (
            <button
              key={r.id}
              onClick={() => setOpen(r)}
              title="Check this round"
              className="shrink-0 rounded-lg border border-line bg-panel px-3 py-1.5 text-left hover:border-[#3a3f58]"
              style={r.opened ? { borderBottomColor: TIERS[r.opened.tier].color } : undefined}
            >
              <div className="text-[11px] text-muted whitespace-nowrap">
                {r.opened ? TIERS[r.opened.tier].name : net > 0 ? "Won" : net < 0 ? "Lost" : "Push"}
              </div>
              <Chips v={net} sign={net !== 0} className={`text-sm font-semibold ${net > 0 ? "text-gold" : "text-white/70"}`} />
            </button>
          );
        })}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title="Check this round">
        {open && <RoundCheck key={open.id} r={open} sent={sentFor(open.id)} />}
      </Modal>
    </div>
  );
}

function RoundCheck({ r, sent }: { r: HouseRound; sent?: Sent }) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void checkRound(r, sent)
      .catch(() => false)
      .then((v) => live && setOk(v));
    return () => {
      live = false;
    };
  }, [r, sent]);
  const rows: [string, string][] = [
    ["Our seed's hash, shown before the round", r.fair.hash],
    ["Our seed", r.fair.serverSeed],
    ["Your browser's number", r.fair.clientSeed],
  ];
  return (
    <div className="space-y-3 text-sm">
      <div className={`flex items-center gap-1.5 font-semibold ${ok ? "text-win" : ok === false ? "text-red-400" : "text-muted"}`}>
        {ok === false ? <IconCircleX size={18} /> : <IconCircleCheck size={18} />}
        {ok === null ? "Checking…" : ok ? "This round checks out" : "This round failed the check"}
      </div>
      <p className="text-muted">
        {r.opened
          ? `Roll ${r.opened.roll.toLocaleString("en-US")} of 100,000 in the ${caseById(r.opened.case)?.name ?? "case"}: ${TIERS[r.opened.tier].name}.`
          : `You had ${r.blackjack!.hands.map((h) => total(h.cards).n).join(" and ")}, the dealer had ${total(r.blackjack!.dealer).n}. Staked ${fmtChips(bjStaked(r.blackjack!))} chips.`}{" "}
        Your browser just worked it out again from both seeds.
      </p>
      {rows.map(([label, v]) => (
        <div key={label}>
          <div className="text-xs text-muted">{label}</div>
          <div translate="no" className="notranslate font-mono text-xs break-all text-[#c4c7dc]">
            {v}
          </div>
        </div>
      ))}
    </div>
  );
}

/** One line under each game: play money, and the hash of the next round. */
export function HouseNote({ hash, children }: { hash?: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span>{children}</span>
      {hash && (
        <span className="inline-flex items-center gap-1.5 min-w-0" title={`Hash of the next round's seed: ${hash}`}>
          <IconShieldCheck size={14} className="text-win shrink-0" /> Next round
          <span translate="no" className="notranslate font-mono">
            {hash.slice(0, 12)}…
          </span>
        </span>
      )}
    </div>
  );
}

/** Whole-chip bet box with half, double and max. */
export function BetBox({ bet, setBet, min, max, disabled }: { bet: number; setBet: (v: number) => void; min: number; max: number; disabled?: boolean }) {
  const top = Math.max(min, max);
  const clamp = (v: number) => setBet(Math.min(top, Math.max(min, Math.round(v / CHIP) * CHIP)));
  const b = "chip-btn !px-2.5 h-11 disabled:opacity-40";
  return (
    <div className="flex items-center gap-1.5">
      <label className="relative flex-1 min-w-0">
        <span className="sr-only">Bet in chips</span>
        <ChipIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-lg" />
        <input
          className="input !pl-9 h-11 font-semibold tabular-nums"
          inputMode="numeric"
          disabled={disabled}
          value={bet ? String(bet / CHIP) : ""}
          onChange={(e) => setBet(Math.min(Number(e.target.value.replace(/\D/g, "").slice(0, 7)) * CHIP, max))}
          onBlur={() => clamp(bet)}
        />
      </label>
      <button className={b} disabled={disabled} onClick={() => clamp(bet / 2)}>
        ½
      </button>
      <button className={b} disabled={disabled} onClick={() => clamp(bet * 2)}>
        2×
      </button>
      <button className={b} disabled={disabled} onClick={() => clamp(max)}>
        Max
      </button>
    </div>
  );
}
