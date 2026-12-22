"use client";

import { useState } from "react";
import { fmtUsd } from "@/lib/config";
import { useWallet } from "./hooks";
import { IconTrendingUp } from "@tabler/icons-react";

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
    <div className={`panel px-5 py-4 ${on ? "!border-win/40" : ""}`}>
      <div className="flex items-center gap-4">
        <div className="grid place-items-center w-10 h-10 rounded-xl bg-win/15 text-win shrink-0">
          <IconTrendingUp size={22} stroke={2} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display text-base">
            Earn <span className="text-win">{pct}% APY</span> on idle USDC
          </div>
          {on ? (
            <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
              <span>
                <b className="text-win font-medium">{fmtUsd(value)}</b> earning
              </span>
              <span>≈ {fmtUsd(Math.round(value * apy))}/yr</span>
              {idle >= 1_000_000 && (
                <button
                  className="text-gold hover:underline disabled:opacity-50"
                  disabled={busy}
                  onClick={() => run(async () => void (await earn.move("deposit")))}
                >
                  Add idle {fmtUsd(idle)}
                </button>
              )}
            </div>
          ) : (
            <div className="text-sm text-muted">Lent on Kamino. Stays in your wallet, no lockup. Variable rate.</div>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Earn on idle balance"
          disabled={busy}
          onClick={toggle}
          className={`relative shrink-0 w-12 h-7 rounded-full transition-colors disabled:opacity-60 ${on ? "bg-win" : "bg-[#2c2f45]"}`}
        >
          <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
        </button>
      </div>
    </div>
  );
}
