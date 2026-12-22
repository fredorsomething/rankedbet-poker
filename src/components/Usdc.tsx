import TokenUSDC from "@web3icons/react/icons/tokens/TokenUSDC";
import { fmtUsd } from "@/lib/config";

/** The official USDC coin. Sized by font size, so it lines up with the text next to it. */
export function UsdcIcon({ className = "" }: { className?: string }) {
  return (
    <TokenUSDC
      variant="branded"
      aria-label="USDC"
      role="img"
      className={`inline-block w-[1.4em] h-[1.4em] shrink-0 align-[-0.32em] -mx-[0.13em] ${className}`}
    />
  );
}

/** An amount of USDC: the coin, then the number (no "$"). */
export function Usdc({ v, sign = false, className = "" }: { v: number; sign?: boolean; className?: string }) {
  return (
    <span translate="no" className={`notranslate inline-flex items-center gap-1 align-middle ${className}`}>
      <UsdcIcon />
      {fmtUsd(v, { sign }).replace("$", "")}
    </span>
  );
}

/** Two USDC amounts with one coin, e.g. blinds "0.05/0.10". */
export function UsdcPair({ a, b, sep = "/" }: { a: number; b: number; sep?: string }) {
  return (
    <span translate="no" className="notranslate inline-flex items-center gap-1 align-middle">
      <UsdcIcon />
      {fmtUsd(a).replace("$", "")}
      {sep}
      {fmtUsd(b).replace("$", "")}
    </span>
  );
}
