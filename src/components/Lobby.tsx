"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  DAILY_CHIPS,
  FREE_STAKES,
  GAME_NAMES,
  MAX_ROOMS,
  STAKES,
  fmtChips,
  fmtUsd,
  isFree,
  makeDef,
  type Currency,
  type Game,
  type TableDef,
} from "@/lib/config";
import { Chips, ChipIcon, ChipsPair, useFreeChips } from "./FreeChips";
import { UsdcIcon, UsdcPair } from "./Usdc";
import { useApp } from "./Providers";
import { ContinuePlaying } from "./MyTables";
import { Modal, Toast, usePoll } from "./ui";
import { IconCopy, IconLock, IconPlus, IconTrash } from "@tabler/icons-react";

type LobbyTable = TableDef & {
  players: number;
  seats: ({ username: string; avatar: string; level: number } | null)[];
  inPlay: number;
  phase: string;
  handNo: number;
};
type Room = TableDef & { players: number };

const MODE_KEY = "rb:lobbyMode";
const GAMES = [
  ["all", "All games"],
  ["nlh", "Hold'em"],
  ["plo", "Omaha"],
] as const;
const SIZES = [
  ["all", "Any size"],
  ["6", "6-max"],
  ["2", "Heads-up"],
] as const;

export const roomLink = (id: string) => `${typeof window === "undefined" ? "https://rankedbet.com" : window.location.origin}/table/${id}`;

/** Two- or three-way switch used across the lobby toolbar. */
function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, React.ReactNode])[] }) {
  return (
    <div className="flex p-0.5 rounded-lg bg-panel2 border border-line shrink-0">
      {options.map(([k, l]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={`px-2.5 sm:px-3 h-8 rounded-md text-[13px] font-medium whitespace-nowrap flex items-center gap-1.5 ${
            value === k ? "bg-white/[.12] text-white" : "text-muted hover:text-white"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export default function Lobby() {
  const { authenticated, login } = useApp();
  const router = useRouter();
  const [data, setData] = useState<{ tables: LobbyTable[]; online: number; hands24h: number } | null>(null);
  const [mode, setModeState] = useState<Currency>("usdc");
  const [game, setGame] = useState<"all" | Game>("all");
  const [size, setSize] = useState<"all" | "6" | "2">("all");
  const [creating, setCreating] = useState(false);
  const wide = useWide();
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => localStorage.getItem(MODE_KEY) === "chips" && setModeState("chips"), 0);
    return () => clearTimeout(t);
  }, []);
  const setMode = (m: Currency) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };

  usePoll(async () => {
    const r = await fetch("/api/lobby", { cache: "no-store" }).then((x) => x.json());
    if (r.tables) setData(r);
  }, 4000);

  const all = data?.tables ?? [];
  const shown = all.filter((t) => t.currency === mode && (game === "all" || t.game === game) && (size === "all" || String(t.maxSeats) === size));
  const inPlay = all.filter((t) => !isFree(t)).reduce((a, t) => a + t.inPlay, 0);
  const seated = all.reduce((a, t) => a + t.players, 0);

  const privateRooms = <PrivateRooms onCreate={() => (authenticated ? setCreating(true) : login())} onError={(msg) => setToast({ msg, kind: "error" })} />;

  return (
    <div className="p-3 sm:p-6 max-w-[920px] mx-auto">
      {/* banner, with private tables beside it from tablet width up */}
      <div className="grid md:grid-cols-[minmax(0,440px)_minmax(270px,1fr)] gap-3 mb-4">
        <Hero
          onPlay={() => {
            if (!authenticated) return login();
            // quick seat: the busiest table with a free seat in the current mode
            const open = all.filter((t) => t.currency === mode && t.players < t.maxSeats).sort((x, y) => y.players - x.players);
            if (open[0]) router.push(`/table/${open[0].id}`);
          }}
        />
        {wide && privateRooms}
      </div>
      <ContinuePlaying />

      <div className="flex items-center gap-2 mb-2.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
        <Seg
          value={mode}
          onChange={setMode}
          options={[
            [
              "usdc",
              <>
                <UsdcIcon /> Cash
              </>,
            ],
            [
              "chips",
              <>
                <ChipIcon /> Free
              </>,
            ],
          ]}
        />
        <Seg value={game} onChange={setGame} options={GAMES} />
        <Seg value={size} onChange={setSize} options={SIZES} />
        <div className="ml-auto hidden xl:flex items-center gap-4 text-[13px] text-muted whitespace-nowrap">
          <span>
            <b className="text-white font-medium">{data?.online ?? "…"}</b> online
          </span>
          <span>
            <b className="text-white font-medium">{data ? seated : "…"}</b> seated
          </span>
          <span>
            <b className="text-win font-medium">{data ? fmtUsd(inPlay) : "…"}</b> in play
          </span>
        </div>
      </div>

      {mode === "chips" && <FreeClaim onResult={(msg, kind) => setToast({ msg, kind })} />}

      {!data ? (
        <div className="panel h-[360px] animate-pulse" />
      ) : shown.length ? (
        <TableList tables={shown} />
      ) : (
        <div className="panel py-10 text-center text-muted text-sm">No tables match.</div>
      )}

      {!wide && <div className="mt-6">{privateRooms}</div>}
      <CreateRoom open={creating} onClose={() => setCreating(false)} defaultCurrency={mode} />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

const BANNER_W = [640, 1080, 1600];

/** md and up (768px), tracked live. */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}
const srcset = (ext: string) => BANNER_W.map((w) => `/banner/lobby-${w}.${ext} ${w}w`).join(", ");

/** Lobby banner with a Play now button on its lower left. AVIF with a WebP fallback, sized to the screen. */
function Hero({ onPlay }: { onPlay: () => void }) {
  return (
    <div className="hero relative overflow-hidden rounded-xl border border-line bg-[#2a1160] self-start" style={{ aspectRatio: "2000 / 711" }}>
      <picture>
        <source type="image/avif" srcSet={srcset("avif")} sizes="(min-width: 768px) 440px, 100vw" />
        <source type="image/webp" srcSet={srcset("webp")} sizes="(min-width: 768px) 440px, 100vw" />
        <img
          src="/banner/lobby-1080.webp"
          alt="rankedbet.com Poker"
          width={2000}
          height={711}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover"
        />
      </picture>
      <button onClick={onPlay} className="hero-play absolute">
        PLAY NOW
      </button>
    </div>
  );
}

/** Blinds or a buy-in range, in the table's currency. */
function Pair({ t, a, b, sep = "/" }: { t: { currency: Currency }; a: number; b: number; sep?: string }) {
  return isFree(t) ? <ChipsPair a={a} b={b} sep={sep} /> : <UsdcPair a={a} b={b} sep={sep} />;
}

/** Narrow lists stack: name and seats on top, blinds and buy-in under them, Join down the right. */
const COLS = "grid grid-cols-[1fr_auto_auto] @[600px]:grid-cols-[minmax(106px,1fr)_1.1fr_1.45fr_1.3fr_auto] gap-x-3 @[600px]:gap-x-4";

function TableList({ tables }: { tables: LobbyTable[] }) {
  return (
    <div className="panel overflow-hidden @container">
      <div className="hidden @[600px]:block border-b border-line">
        <div className={`${COLS} px-5 py-2.5 text-xs uppercase tracking-wide text-muted`}>
          <span>Table</span>
          <span>Blinds</span>
          <span>Buy-in</span>
          <span>Players</span>
          <span className="w-[92px]" />
        </div>
      </div>
      {tables.map((t) => (
        <Row key={t.id} t={t} />
      ))}
    </div>
  );
}

function Row({ t }: { t: LobbyTable }) {
  const full = t.players >= t.maxSeats;
  const live = t.phase !== "waiting";
  const money = `font-bold ${isFree(t) ? "text-gold" : "text-win"}`;
  return (
    <Link
      href={`/table/${t.id}`}
      className={`${COLS} items-center gap-y-2 px-3 @[600px]:px-5 py-3 border-b border-line last:border-b-0 hover:bg-white/[.03] transition-colors`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[17px] text-white truncate">{t.name}</span>
          {live && <span className="w-1.5 h-1.5 rounded-full bg-win shrink-0" title="Hand in progress" />}
        </div>
        <div className="text-[13px] text-muted truncate">
          {t.game === "plo" ? "Omaha" : "Hold'em"} · {t.maxSeats === 2 ? "HU" : `${t.maxSeats}-max`}
        </div>
      </div>
      <div className="@[600px]:contents row-start-2 col-start-1 col-span-2 flex gap-x-5">
        {(
          [
            ["Blinds", t.sb, t.bb, "/"],
            ["Buy-in", t.minBuyin, t.maxBuyin, "–"],
          ] as const
        ).map(([label, a, b, sep]) => (
          <div key={label}>
            <div className="@[600px]:hidden text-[11px] text-muted leading-tight">{label}</div>
            <div className={`text-[14px] max-[340px]:text-[13px] @[600px]:text-[15px] @[760px]:text-lg whitespace-nowrap ${money}`}>
              <Pair t={t} a={a} b={b} sep={sep} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <div className="flex gap-1 @[760px]:gap-1.5 max-[350px]:hidden">
          {t.seats.map((s, i) => (
            <span key={i} title={s?.username} className={`w-2.5 h-2.5 @[760px]:w-3 @[760px]:h-3 rounded-full ${s ? "bg-win" : "bg-white/12"}`} />
          ))}
        </div>
        <span className={`text-[15px] @[760px]:text-base font-semibold tabular-nums ${t.players ? "text-white" : "text-muted"}`}>
          {t.players}/{t.maxSeats}
        </span>
      </div>
      <span className={`btn ${full ? "btn-dark" : "btn-green"} !py-2 !px-0 w-[68px] @[600px]:w-[92px] text-base row-span-2 @[600px]:row-span-1`}>
        {full ? "Watch" : "Join"}
      </span>
    </Link>
  );
}

/** Daily free-chip claim, shown above the free tables. */
function FreeClaim({ onResult }: { onResult: (msg: string, kind: "ok" | "error") => void }) {
  const { chips, claimable, signedIn, claim, busy } = useFreeChips();
  return (
    <div className="flex items-center gap-2.5 mb-2.5 px-1 text-sm text-muted">
      <span>Play money, no cash value.</span>
      <div className="ml-auto flex items-center gap-2.5">
        {signedIn && <Chips v={chips} className="text-white font-medium" />}
        {(!signedIn || claimable) && (
          <button
            className="btn btn-violet !py-1 !px-3 text-sm"
            disabled={busy}
            onClick={async () => {
              try {
                const r = await claim();
                if (r) onResult(`+${fmtChips(r.claimed)} free chips`, "ok");
              } catch (e) {
                onResult((e as Error).message, "error");
              }
            }}
          >
            {busy ? "Claiming…" : `Claim ${fmtChips(DAILY_CHIPS)}`}
          </button>
        )}
      </div>
    </div>
  );
}

/** Private tables: create one, join one by code, and the ones you've made. */
function PrivateRooms({ onCreate, onError }: { onCreate: () => void; onError: (msg: string) => void }) {
  const { api, authenticated } = useApp();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const full = rooms.length >= MAX_ROOMS;

  usePoll(
    async () => {
      if (!authenticated) return setRooms([]);
      const r = await api<{ rooms: Room[] }>("/api/rooms").catch(() => null);
      if (r) setRooms(r.rooms);
    },
    10_000,
    [authenticated],
  );

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    try {
      const r = await api<{ room: TableDef }>(`/api/rooms?code=${encodeURIComponent(code.trim())}`);
      router.push(`/table/${r.room.id}`);
    } catch (err) {
      onError((err as Error).message);
      setBusy(false);
    }
  };
  const copy = async (id: string) => {
    await navigator.clipboard.writeText(roomLink(id)).catch(() => {});
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };
  const remove = async (id: string) => {
    setDeleting(true);
    try {
      setRooms((await api<{ rooms: Room[] }>(`/api/rooms?id=${encodeURIComponent(id)}`, { method: "DELETE" })).rooms);
    } catch (err) {
      onError((err as Error).message);
    }
    setDeleting(false);
    setConfirming(null);
  };

  return (
    <section className="panel p-3 flex flex-col gap-2.5 min-w-0 @container">
      <div className="flex items-center gap-1.5 text-sm font-semibold">
        <IconLock size={15} className="text-muted" /> Private tables
        <span className="text-muted font-normal text-xs ml-1 max-xl:hidden">Play with friends by link or code</span>
        {rooms.length > 0 && (
          <span className="ml-auto text-xs text-muted font-medium tabular-nums">
            {rooms.length}/{MAX_ROOMS}
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
        <button className="btn btn-violet shrink-0" onClick={onCreate} disabled={full}>
          <IconPlus size={16} stroke={2.4} /> Create table
        </button>
        <form onSubmit={join} className="flex gap-2 min-w-0 sm:flex-[1_1_200px]">
          <input
            className="input flex-1 min-w-0 uppercase tracking-[.2em] font-semibold placeholder:normal-case placeholder:tracking-normal placeholder:font-normal"
            placeholder="Enter a code"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button className="btn btn-dark shrink-0" disabled={busy || code.length < 6}>
            {busy ? "…" : "Join"}
          </button>
        </form>
      </div>
      {full && <div className="text-xs text-muted">You have {MAX_ROOMS} private tables. Delete one to make another.</div>}
      {rooms.length > 0 && (
        <div className="rounded-lg border border-line">
          {rooms.map((r) => (
            <div key={r.id} className="flex items-center gap-1.5 pl-3 pr-1.5 h-12 md:h-10 border-b border-line last:border-b-0 text-sm">
              {confirming === r.id ? (
                <>
                  <span className="min-w-0 flex-1 truncate">Delete {r.name}?</span>
                  <button className="btn btn-red !py-1 !px-2.5 text-[13px]" disabled={deleting} onClick={() => remove(r.id)}>
                    {deleting ? "Deleting…" : "Delete"}
                  </button>
                  <button className="btn btn-dark !py-1 !px-2.5 text-[13px]" disabled={deleting} onClick={() => setConfirming(null)}>
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <Link href={`/table/${r.id}`} className="min-w-0 flex-1 hover:text-gold">
                    <div className="font-semibold truncate leading-tight">{r.name}</div>
                    <div className="text-[11px] text-muted leading-tight">
                      {r.players}/{r.maxSeats} seated
                    </div>
                  </Link>
                  <span className="hidden @[300px]:inline font-mono font-semibold tracking-wider text-[13px] text-white/90 mr-1">{r.code}</span>
                  <button className="icon-btn !h-8 !min-w-8" title="Copy invite link" aria-label="Copy invite link" onClick={() => copy(r.id)}>
                    {copied === r.id ? <span className="text-xs text-win px-1">Copied</span> : <IconCopy size={16} />}
                  </button>
                  <button
                    className="icon-btn !h-8 !min-w-8 hover:!text-red-400"
                    title="Delete table"
                    aria-label={`Delete ${r.name}`}
                    onClick={() => setConfirming(r.id)}
                  >
                    <IconTrash size={16} />
                  </button>
                  <Link href={`/table/${r.id}`} className="hidden @[330px]:inline-flex btn btn-green !py-1 !px-2.5 text-[13px]">
                    Open
                  </Link>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CreateRoom({ open, onClose, defaultCurrency }: { open: boolean; onClose: () => void; defaultCurrency: Currency }) {
  const { api } = useApp();
  const router = useRouter();
  const [game, setGame] = useState<Game>("nlh");
  const [currency, setCurrency] = useState<Currency | null>(null);
  const [stake, setStake] = useState<string | null>(null);
  const [seats, setSeats] = useState<"6" | "2">("6");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cur = currency ?? defaultCurrency;
  const stakes = cur === "chips" ? FREE_STAKES : STAKES;
  const st = stakes.some((x) => x.key === stake) ? stake! : stakes[cur === "chips" ? 0 : 2].key;
  const preview = makeDef({ id: "x", game, currency: cur, stake: st, seats: Number(seats) })!;

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ room: TableDef }>("/api/rooms", { method: "POST", json: { game, currency: cur, stake: st, seats: Number(seats) } });
      router.push(`/table/${r.room.id}`);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const label = "text-xs text-muted mb-1.5";
  return (
    <Modal open={open} onClose={onClose} title="Private table">
      <div className="space-y-4">
        <div>
          <div className={label}>Game</div>
          <Seg
            value={game}
            onChange={setGame}
            options={[
              ["nlh", GAME_NAMES.nlh],
              ["plo", GAME_NAMES.plo],
            ]}
          />
        </div>
        <div className="flex gap-6">
          <div>
            <div className={label}>Play for</div>
            <Seg
              value={cur}
              onChange={setCurrency}
              options={[
                [
                  "usdc",
                  <>
                    <UsdcIcon /> USDC
                  </>,
                ],
                [
                  "chips",
                  <>
                    <ChipIcon /> Free chips
                  </>,
                ],
              ]}
            />
          </div>
          <div>
            <div className={label}>Seats</div>
            <Seg
              value={seats}
              onChange={setSeats}
              options={[
                ["6", "6-max"],
                ["2", "Heads-up"],
              ]}
            />
          </div>
        </div>
        <div>
          <div className={label}>Blinds</div>
          <div className="flex flex-wrap gap-1.5">
            {stakes.map((x) => (
              <button
                key={x.key}
                onClick={() => setStake(x.key)}
                className={`px-3 h-8 rounded-lg border text-[13px] font-medium ${st === x.key ? "border-gold bg-gold/10 text-white" : "border-line bg-panel2 text-muted hover:text-white"}`}
              >
                <Pair t={{ currency: cur }} a={x.sb} b={x.bb} />
              </button>
            ))}
          </div>
          <div className="text-xs text-muted mt-2 flex items-center gap-1">
            Buy-in <Pair t={preview} a={preview.minBuyin} b={preview.maxBuyin} sep="–" />
          </div>
        </div>
        {err && <div className="text-sm text-[#ff8a8a]">{err}</div>}
        <button className="btn btn-green w-full" onClick={create} disabled={busy}>
          {busy ? "Creating…" : "Create and get link"}
        </button>
      </div>
    </Modal>
  );
}
