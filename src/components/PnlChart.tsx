"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Watermark } from "./ui";
import { fmtAmt, type Currency } from "@/lib/config";

export type PnlPoint = { t: string; net: number; cum: number };

const H = 220;
const PAD = { top: 16, right: 16, bottom: 26, left: 58 };
const LINE = "#ffb800"; // brand gold: one series, so polarity is read from the $0 line and signed values

/** Cumulative hand P&L: one line, a $0 reference, and a crosshair readout. */
export default function PnlChart({ points, currency = "usdc" }: { points: PnlPoint[]; currency?: Currency }) {
  const fmt = (v: number) => `${fmtAmt(v, currency, { sign: true })}${currency === "chips" ? " chips" : ""}`;
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => {
    // a leading zero-point so a single hand still draws a segment
    const vals = [points.length ? points[0].cum - points[0].net : 0, ...points.map((p) => p.cum)];
    let lo = Math.min(0, ...vals);
    let hi = Math.max(0, ...vals);
    if (hi - lo < 1e6) {
      const mid = (hi + lo) / 2;
      lo = Math.min(lo, mid - 5e5);
      hi = Math.max(hi, mid + 5e5);
    }
    const span = hi - lo;
    lo -= span * 0.08;
    hi += span * 0.08;
    const iw = w - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (vals.length === 1 ? iw : (i / (vals.length - 1)) * iw);
    const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * ih;
    const ticks = niceTicks(lo, hi, 4);
    const line = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    const area = `${line}L${x(vals.length - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;
    return { vals, x, y, ticks, line, area, iw };
  }, [points, w]);

  if (!points.length) {
    return (
      <div ref={wrap} className="h-[120px] flex items-center justify-center text-muted text-sm">
        No hands yet
      </div>
    );
  }

  const last = g.vals.length - 1;
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * g.iw;
    const i = Math.round((px / g.iw) * last);
    setHover(Math.max(1, Math.min(last, i)));
  };
  const hp = hover != null ? points[hover - 1] : null;
  const hx = hover != null ? g.x(hover) : 0;

  return (
    <div ref={wrap} className="relative select-none">
      <Watermark className="left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 text-white/[.07] text-[clamp(20px,5vw,40px)]" />
      <svg
        className="relative"
        width={w}
        height={H}
        role="img"
        aria-label={`Cumulative profit and loss over ${points.length} hands, ending at ${fmt(points[points.length - 1].cum)}`}
      >
        {g.ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={w - PAD.right} y1={g.y(t)} y2={g.y(t)} stroke="#252838" strokeWidth={1} />
            <text x={PAD.left - 8} y={g.y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="#8a8fa8">
              {compact(t, currency)}
            </text>
          </g>
        ))}
        {/* $0 reference */}
        <line x1={PAD.left} x2={w - PAD.right} y1={g.y(0)} y2={g.y(0)} stroke="#8a8fa8" strokeWidth={1.5} strokeDasharray="6 4" />
        <path d={g.area} fill={LINE} opacity={0.1} />
        <path d={g.line} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={g.x(last)} cy={g.y(g.vals[last])} r={4.5} fill={LINE} stroke="#13141f" strokeWidth={2} />
        <text x={PAD.left} y={H - 6} fontSize={11} fill="#8a8fa8">
          {points.length === 1 ? "1 hand" : `${points.length.toLocaleString()} hands`}
        </text>
        <text x={w - PAD.right} y={H - 6} fontSize={11} fill="#8a8fa8" textAnchor="end">
          latest
        </text>
        {hover != null && (
          <>
            <line x1={hx} x2={hx} y1={PAD.top} y2={H - PAD.bottom} stroke="#8a8fa8" strokeWidth={1} />
            <circle cx={hx} cy={g.y(g.vals[hover])} r={5} fill={LINE} stroke="#13141f" strokeWidth={2} />
          </>
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={g.iw}
          height={H - PAD.top - PAD.bottom}
          fill="transparent"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hp && (
        <div
          className="absolute pointer-events-none panel px-3 py-2 text-xs shadow-xl whitespace-nowrap"
          style={{ left: Math.min(Math.max(hx - 80, 0), w - 170), top: 0 }}
        >
          <div className="text-muted">
            Hand {hover!.toLocaleString()} of {points.length.toLocaleString()} ·{" "}
            {new Date(hp.t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </div>
          <div className="flex justify-between gap-4 mt-1">
            <span className="text-muted">This hand</span>
            <span className="font-semibold">{fmt(hp.net)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted">Running total</span>
            <span className="font-semibold">{fmt(hp.cum)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function niceTicks(lo: number, hi: number, n: number) {
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(Math.round(v));
  return out;
}

function compact(micro: number, currency: Currency) {
  const v = micro / 1e6;
  const a = Math.abs(v);
  const s = (v < 0 ? "-" : "") + (currency === "chips" ? "" : "$");
  if (a >= 1000) return `${s}${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k`;
  if (a >= 10 || a === 0) return `${s}${a.toFixed(0)}`;
  return `${s}${a.toFixed(a >= 1 ? 1 : 2)}`;
}
