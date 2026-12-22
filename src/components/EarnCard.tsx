"use client";

import { useState } from "react";
import { fmtUsd } from "@/lib/config";
import { useWallet } from "./hooks";
import { IconCheck, IconTrendingUp } from "@tabler/icons-react";

type ToastFn = (t: { msg: string; kind: "ok" | "error" }) => void;

/** One-tap savings: idle USDC earns Kamino's lending rate and comes back automatically on buy-in. */
export default function EarnCard({ onToast }: { onToast: ToastFn }) {
  const { info, earn } = useWallet();
  const [working, setWorking] = useState(false);
  if (!info?.earn?.available) return null;

  const { on, value, apy } = info.earn;
  const idle = info.usdc;
  const pct = (apy * 100).toFixed(2);
  const busy = working || !!earn.busy;

  async function run(fn: () => Promise<void>) {
    setWorking(true);
    try {
      await fn();
    } catch (e) {
      onToast({ msg: (e as Error).message, kind: "error" });
    } finally {
      setWorking(false);
    }
  }

  const toggle = () =>
    run(async () => {
      if (!on) {
        await earn.setOn(true);
        if (idle >= 1_000_000) {
          const r = await earn.move("deposit");
          onToast({ msg: `Earning ${pct}% on ${fmtUsd(r.amount)}`, kind: "ok" });
        } else {
          onToast({ msg: "Savings on. New deposits and cash-outs will start earning.", kind: "ok" });
        }
      } else {
        await earn.setOn(false);
        if (value > 0) {
          const r = await earn.move("withdraw");
          onToast({ msg: `${fmtUsd(r.amount)} moved back to your wallet`, kind: "ok" });
        } else {
          onToast({ msg: "Savings off", kind: "ok" });
        }
      }
    });

  return (
    <div className={`panel p-5 relative overflow-hidden ${on ? "border-win/50" : ""}`}>
      <div className={`absolute inset-0 pointer-events-none bg-gradient-to-r ${on ? "from-win/15" : "from-win/5"} to-transparent`} />
      <div className="relative flex flex-col md:flex-row md:items-center gap-4">
        <div className="grid place-items-center w-16 h-16 rounded-2xl bg-win/15 border border-win/40 text-win shrink-0">
          <IconTrendingUp size={34} stroke={2} />
        </div>
        <div className="flex-1">
          <div className="font-display text-2xl">
            Earn <span className="text-win">{pct}% APY</span> on your idle balance
          </div>
          <p className="text-muted text-sm mt-1 max-w-2xl">
            Switch it on and any USDC you&apos;re not playing with is lent out on{" "}
            <a className="text-white hover:underline" href="https://kamino.com" target="_blank" rel="noreferrer">
              Kamino
            </a>
            . It stays in your own wallet, there&apos;s nothing to lock up, and buy-ins and withdrawals pull from it automatically. We pay the network fees.
          </p>
          {on && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3 text-sm">
              <div>
                <span className="text-muted">Earning </span>
                <b className="font-display text-lg text-win">{fmtUsd(value)}</b>
              </div>
              <div>
                <span className="text-muted">≈ </span>
                <b className="text-white">{fmtUsd(Math.round(value * apy))}</b>
                <span className="text-muted"> / year</span>
              </div>
              {idle >= 1_000_000 && (
                <button
                  className="text-gold hover:underline disabled:opacity-50"
                  disabled={busy}
                  onClick={() => run(async () => void (await earn.move("deposit")))}
                >
                  Move idle {fmtUsd(idle)} in now
                </button>
              )}
            </div>
          )}
          <div className="text-[11px] text-muted mt-2">
            Variable rate, set by Kamino&apos;s USDC lending market. Lending protocols carry smart-contract risk.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Earn on idle balance"
          disabled={busy}
          onClick={toggle}
          className={`relative shrink-0 w-[92px] h-[46px] rounded-full border-2 transition-colors disabled:opacity-60 ${on ? "bg-win/80 border-win" : "bg-panel2 border-line"}`}
        >
          <span
            className={`absolute top-1/2 -translate-y-1/2 w-[36px] h-[36px] rounded-full bg-white shadow-lg transition-all grid place-items-center text-sm font-bold text-win ${on ? "left-[48px]" : "left-[4px]"}`}
          >
            {busy ? "…" : on ? <IconCheck size={18} stroke={3} /> : null}
          </span>
          <span className={`absolute top-1/2 -translate-y-1/2 font-display text-sm ${on ? "left-3 text-white" : "right-3 text-muted"}`}>
            {on ? "ON" : "OFF"}
          </span>
        </button>
      </div>
    </div>
  );
}
