import { fmtUsd } from "@/lib/config";

/** The USDC coin. Sized by font size, so it lines up with the text next to it. */
export function UsdcIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`inline-block w-[1.05em] h-[1.05em] shrink-0 align-[-0.15em] ${className}`} aria-label="USDC" role="img">
      <circle cx="16" cy="16" r="16" fill="#2775CA" />
      <path
        fill="#fff"
        d="M20.4 18.1c0-2.3-1.4-3.1-4.2-3.4-2-.3-2.4-.8-2.4-1.7s.7-1.5 2-1.5c1.2 0 1.8.4 2.1 1.4.1.2.2.3.4.3h1c.3 0 .5-.2.5-.5v-.1c-.3-1.4-1.4-2.5-2.9-2.6V8.6c0-.3-.2-.5-.6-.5h-.9c-.3 0-.5.2-.6.5V10c-1.9.3-3.1 1.6-3.1 3.2 0 2.2 1.3 3 4.1 3.4 1.9.3 2.5.7 2.5 1.8s-.9 1.8-2.2 1.8c-1.7 0-2.3-.7-2.5-1.7-.1-.3-.3-.4-.5-.4h-1.1c-.3 0-.5.2-.5.5v.1c.3 1.6 1.3 2.7 3.4 3v1.5c0 .3.2.5.6.5h.9c.3 0 .5-.2.6-.5v-1.5c1.9-.3 3.2-1.7 3.2-3.4z"
      />
      <path
        fill="#fff"
        d="M12.9 24.6c-4.9-1.8-7.4-7.2-5.6-12 .9-2.6 3-4.6 5.6-5.6.3-.1.4-.3.4-.6v-.9c0-.3-.1-.5-.4-.5-.1 0-.2 0-.2.1-5.9 1.9-9.2 8.2-7.3 14.1 1.1 3.5 3.8 6.2 7.3 7.3.3.1.5 0 .6-.3v-1c0-.3-.2-.5-.4-.6zm6.6-20.4c-.3-.1-.5 0-.6.3v.9c0 .3.2.6.4.7 4.9 1.8 7.4 7.2 5.6 12-.9 2.6-3 4.6-5.6 5.6-.3.1-.4.3-.4.6v.9c0 .3.1.5.4.5.1 0 .2 0 .2-.1 5.9-1.9 9.2-8.2 7.3-14.1-1.1-3.6-3.9-6.3-7.3-7.4z"
      />
    </svg>
  );
}

/** An amount of USDC: the coin, then the number (no "$"). */
export function Usdc({ v, sign = false, className = "" }: { v: number; sign?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <UsdcIcon />
      {fmtUsd(v, { sign }).replace("$", "")}
    </span>
  );
}

/** Two USDC amounts with one coin, e.g. blinds "0.05/0.10". */
export function UsdcPair({ a, b, sep = "/" }: { a: number; b: number; sep?: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <UsdcIcon />
      {fmtUsd(a).replace("$", "")}
      {sep}
      {fmtUsd(b).replace("$", "")}
    </span>
  );
}
