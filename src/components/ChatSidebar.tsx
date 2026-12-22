"use client";

import { useEffect, useRef, useState } from "react";
import { IconCoin, IconGif, IconSearch, IconSend, IconX } from "@tabler/icons-react";
import { fmtUsd } from "@/lib/config";
import { useApp } from "./Providers";
import { TipModal } from "./Social";
import { PlayerName, Toast, usePoll } from "./ui";
import { Avatar } from "./icons";

type Msg = {
  id: number;
  body: string;
  at: string;
  username: string;
  avatar: string;
  level: number;
  badges: string[];
  owner: boolean;
  kind?: "user" | "tip" | "rep" | "gif";
  meta?: { to?: string; amount?: number; url?: string; w?: number; h?: number } | null;
};

type Gif = { id: string; title: string; preview: string; url: string; w: number; h: number };

export default function ChatSidebar() {
  const { me, api, login, authenticated } = useApp();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [online, setOnline] = useState<number | null>(null);
  const [gifsOn, setGifsOn] = useState(false);
  const [picker, setPicker] = useState(false);
  const lastId = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [tipTo, setTipTo] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "error" } | null>(null);
  const [tipAmount, setTipAmount] = useState<string | undefined>(undefined);

  usePoll(
    async () => {
      const r = await api<{ messages: Msg[] }>(`/api/chat${lastId.current ? `?after=${lastId.current}` : ""}`);
      if (r.messages.length) {
        lastId.current = r.messages[r.messages.length - 1].id;
        setMsgs((m) => [...m, ...r.messages].slice(-150));
      }
    },
    2500,
    [authenticated],
  );

  usePoll(async () => {
    const r = await fetch("/api/lobby").then((x) => x.json());
    if (typeof r.online === "number") setOnline(r.online);
  }, 20_000);

  useEffect(() => {
    fetch("/api/gifs?probe=1")
      .then((r) => r.json())
      .then((j) => setGifsOn(!!j.enabled))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [msgs]);

  async function pullLatest() {
    const r = await api<{ messages: Msg[] }>(`/api/chat?after=${lastId.current}`);
    if (r.messages.length) {
      lastId.current = r.messages[r.messages.length - 1].id;
      setMsgs((m) => [...m, ...r.messages].slice(-150));
    }
  }

  async function post(json: unknown) {
    try {
      await api("/api/chat", { method: "POST", json });
      setErr(null);
      stick.current = true;
      await pullLatest();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const m = t.match(/^\/tip(?:\s+@?(\S+))?(?:\s+\$?([\d.]+))?/i);
    if (t.startsWith("/")) {
      if (!m || !m[1]) {
        setErr("Usage: /tip name amount");
        return;
      }
      setErr(null);
      setText("");
      setTipTo(m[1]);
      if (m[2]) setTipAmount(m[2]);
      return;
    }
    if (await post({ body: t })) setText("");
  }

  return (
    <div className="flex flex-col w-full h-full">
      <div className="flex items-center gap-2 px-4 h-12 border-b border-line text-sm">
        <span className="font-semibold text-white">Chat</span>
        <span className="w-1.5 h-1.5 rounded-full bg-win" />
        <span className="text-muted">{online ?? "…"} online</span>
      </div>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 space-y-2.5"
      >
        {msgs.map((m) =>
          m.kind === "rep" ? null : m.kind === "tip" ? (
            <div key={m.id} className="flex items-center gap-1.5 text-[13px] text-muted px-1">
              <IconCoin size={14} className="text-gold shrink-0" />
              <span className="min-w-0">
                <b className="text-white font-medium">{m.username}</b> tipped <b className="text-white font-medium">{m.meta?.to}</b>
                <b className="ml-1 text-gold font-medium">{fmtUsd(m.meta?.amount ?? 0)}</b>
              </span>
            </div>
          ) : (
            <div key={m.id} className="group relative flex gap-2.5">
              <div className="w-8 h-8 shrink-0 rounded-lg bg-panel2 grid place-items-center">
                <Avatar a={m.avatar} size={18} />
              </div>
              <div className="min-w-0">
                <PlayerName username={m.username} level={m.level} owner={m.owner} badges={m.badges} className="text-[13px]" />
                {m.kind === "gif" && m.meta?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.meta.url}
                    alt={m.body}
                    loading="lazy"
                    width={m.meta.w}
                    height={m.meta.h}
                    className="mt-1 rounded-lg max-w-[200px] h-auto bg-panel2"
                    style={{ aspectRatio: m.meta.w && m.meta.h ? `${m.meta.w} / ${m.meta.h}` : undefined }}
                    onLoad={() => {
                      if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
                    }}
                  />
                ) : (
                  <div className="text-[14px] text-[#c3c6da] break-words leading-snug">{m.body}</div>
                )}
              </div>
              {me?.username && m.username !== me.username && (
                <button
                  type="button"
                  title={`Tip ${m.username}`}
                  onClick={() => {
                    setTipAmount(undefined);
                    setTipTo(m.username);
                  }}
                  className="absolute right-0 top-0 hidden group-hover:grid w-7 h-7 rounded-lg bg-panel2 border border-line hover:border-gold place-items-center text-gold"
                >
                  <IconCoin size={15} />
                </button>
              )}
            </div>
          ),
        )}
      </div>
      <div className="relative p-3 border-t border-line">
        {picker && (
          <GifPicker
            onClose={() => setPicker(false)}
            onPick={async (g) => {
              setPicker(false);
              await post({ gif: { url: g.url, w: g.w, h: g.h, title: g.title } });
            }}
          />
        )}
        {me?.username ? (
          <form onSubmit={send} className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                className={`input !py-2.5 text-sm ${gifsOn ? "!pr-11" : ""}`}
                placeholder="Message"
                maxLength={200}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {gifsOn && (
                <button
                  type="button"
                  onClick={() => setPicker((v) => !v)}
                  title="Send a GIF"
                  aria-label="Send a GIF"
                  className={`absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-lg ${picker ? "text-white bg-white/10" : "text-muted hover:text-white"}`}
                >
                  <IconGif size={22} stroke={1.8} />
                </button>
              )}
            </div>
            <button className="btn btn-gold !px-3" aria-label="Send">
              <IconSend size={18} />
            </button>
          </form>
        ) : (
          <button
            onClick={() => (authenticated ? null : login())}
            className="w-full text-center text-muted text-sm py-2.5 rounded-xl bg-panel2 border border-line"
          >
            {authenticated ? "Pick a username to chat" : "Sign in to chat"}
          </button>
        )}
        {err && <div className="text-red-400 text-xs mt-1.5">{err}</div>}
      </div>
      <TipModal
        key={`${tipTo}-${tipAmount}`}
        to={tipTo}
        initialAmount={tipAmount}
        onClose={() => setTipTo(null)}
        onDone={(msg, kind) => {
          setToast({ msg, kind });
          if (kind === "ok") void pullLatest();
        }}
      />
      <Toast msg={toast?.msg ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </div>
  );
}

/** GIPHY search popover above the chat input: trending until you type. */
// results already fetched this visit, so retyping a search costs nothing
const gifMemo = new Map<string, Gif[]>();

function GifPicker({ onPick, onClose }: { onPick: (g: Gif) => void; onClose: () => void }) {
  const { api } = useApp();
  const [q, setQ] = useState("");
  const [gifs, setGifs] = useState<Gif[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // one-letter searches wait for more typing; trending shows meanwhile
  const term = q.trim().toLowerCase().replace(/\s+/g, " ");
  const key = term.length >= 2 ? term : "";

  useEffect(() => {
    let live = true;
    const memo = gifMemo.get(key);
    const t = setTimeout(
      () => {
        if (memo) {
          setErr(null);
          setGifs(memo);
          return;
        }
        api<{ gifs: Gif[] }>(`/api/gifs?q=${encodeURIComponent(key)}`)
          .then((j) => {
            gifMemo.set(key, j.gifs);
            if (!live) return;
            setErr(null);
            setGifs(j.gifs);
          })
          .catch((e) => live && setErr((e as Error).message || "GIF search failed"));
      },
      memo || !key ? 0 : 650,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, api]);

  return (
    <div className="absolute left-3 right-3 bottom-full mb-2 z-20 rounded-xl border border-line bg-[#12131d] shadow-2xl flex flex-col h-[340px] max-h-[60dvh]">
      <div className="flex items-center gap-2 p-2 border-b border-line">
        <div className="relative flex-1">
          <IconSearch size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input autoFocus className="input !py-1.5 !pl-8 text-sm" placeholder="Search GIPHY" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button type="button" onClick={onClose} className="grid place-items-center w-8 h-8 rounded-lg text-muted hover:text-white" aria-label="Close">
          <IconX size={17} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar p-2">
        {err ? (
          <div className="text-center text-sm text-muted py-8">{err}</div>
        ) : !gifs ? (
          <div className="text-center text-sm text-muted py-8">Loading…</div>
        ) : gifs.length === 0 ? (
          <div className="text-center text-sm text-muted py-8">No GIFs found</div>
        ) : (
          <div className="columns-2 gap-2">
            {gifs.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onPick(g)}
                className="block w-full mb-2 rounded-lg overflow-hidden bg-panel2 hover:ring-2 hover:ring-gold"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.preview} alt={g.title} loading="lazy" className="w-full h-auto" style={{ aspectRatio: `${g.w} / ${g.h}` }} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="px-2.5 py-1.5 border-t border-line text-[10px] text-muted text-right">Powered by GIPHY</div>
    </div>
  );
}
