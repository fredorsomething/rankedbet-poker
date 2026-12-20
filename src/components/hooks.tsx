"use client";

import { useSignTransaction, useWallets } from "@privy-io/react-auth/solana";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useGlideDeposit } from "@paywithglide/glide-react";
import { CLUSTER, PRIVY_SOLANA_CHAIN } from "@/lib/config";
import { useApp } from "./Providers";
import { usePoll } from "./ui";

export function useSigner() {
  const { wallets } = useWallets();
  const { signTransaction } = useSignTransaction();
  const { me } = useApp();
  return useCallback(
    async (b64: string, show = false) => {
      const wallet = wallets.find((w) => w.address === me?.wallet) ?? wallets[0];
      if (!wallet) throw new Error("Wallet not ready yet. Try again in a second.");
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const { signedTransaction } = await signTransaction({
        transaction: bytes,
        wallet,
        chain: PRIVY_SOLANA_CHAIN,
        options: { uiOptions: { showWalletUIs: show } },
      });
      let bin = "";
      for (const b of signedTransaction) bin += String.fromCharCode(b);
      return btoa(bin);
    },
    [wallets, signTransaction, me?.wallet],
  );
}

export type WalletInfo = {
  wallet: string | null;
  usdc: number;
  sol: number;
  earn: { available: boolean; on: boolean; value: number; apy: number };
  atTables: { tableId: string; name: string; stack: number; inPot: number }[];
  payouts: { id: string; amount: number; reason: string; status: string; signature: string | null; created_at: string }[];
  deposits: { id: string; table_id: string; amount: number; status: string; signature: string | null; created_at: string }[];
  withdrawals: { id: string; destination: string; amount: number; status: string; signature: string | null; created_at: string }[];
  earnTxs: { id: string; kind: "deposit" | "withdraw"; amount: number; status: string; signature: string | null; created_at: string }[];
};

/** Everything the user can spend: wallet USDC + savings (pulled automatically on buy-in/withdraw). */
export const spendableOf = (info: WalletInfo | null) => (info ? info.usdc + (info.earn?.value ?? 0) : 0);

type EarnApi = {
  /** Move USDC between the wallet and savings. Signs silently with the embedded wallet. */
  move: (kind: "deposit" | "withdraw", amount?: number) => Promise<{ signature: string; amount: number }>;
  setOn: (on: boolean) => Promise<void>;
  busy: string | null;
};

const noopEarn: EarnApi = { move: async () => ({ signature: "", amount: 0 }), setOn: async () => {}, busy: null };
const WalletCtx = createContext<{ info: WalletInfo | null; refresh: () => Promise<void>; earn: EarnApi }>({
  info: null,
  refresh: async () => {},
  earn: noopEarn,
});

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { authenticated, me, api } = useApp();
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const refresh = useCallback(async () => {
    if (!authenticated || !me) {
      setInfo(null);
      return;
    }
    setInfo(await api<WalletInfo>("/api/wallet"));
  }, [authenticated, me, api]);
  usePoll(refresh, 12_000, [authenticated, me?.id, me?.wallet]);

  const sign = useSigner();
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const move = useCallback(
    async (kind: "deposit" | "withdraw", amount?: number) => {
      if (busyRef.current) throw new Error("A savings move is already in progress");
      busyRef.current = true;
      setBusy(kind);
      try {
        const prep = await api<{ earnId: string; transaction: string; amount: number }>("/api/earn", {
          method: "POST",
          json: { kind, amount: amount ?? "all" },
        });
        const signed = await sign(prep.transaction);
        const r = await api<{ signature: string }>("/api/earn", { method: "PUT", json: { earnId: prep.earnId, signedTransaction: signed } });
        return { signature: r.signature, amount: prep.amount };
      } finally {
        busyRef.current = false;
        setBusy(null);
        void refresh();
      }
    },
    [api, sign, refresh],
  );
  const setOn = useCallback(
    async (on: boolean) => {
      await api("/api/earn", { method: "PATCH", json: { on } });
      setInfo((i) => (i ? { ...i, earn: { ...i.earn, on } } : i));
    },
    [api],
  );

  // Auto-save: with savings on, idle wallet USDC (>= $1) is swept into Kamino. Never on a table
  // page, so it can't race a buy-in; buy-ins pull from savings anyway.
  const pathname = usePathname();
  const lastSweep = useRef(0);
  useEffect(() => {
    if (!info?.earn?.available || !info.earn.on || info.usdc < 1_000_000) return;
    if (pathname?.startsWith("/table/") || busyRef.current) return;
    if (Date.now() - lastSweep.current < 90_000) return;
    const t = setTimeout(() => {
      lastSweep.current = Date.now();
      move("deposit").catch((e) => console.warn("auto-save skipped:", (e as Error).message));
    }, 4_000);
    return () => clearTimeout(t);
  }, [info, pathname, move]);

  return <WalletCtx.Provider value={{ info, refresh, earn: { move, setOn, busy } }}>{children}</WalletCtx.Provider>;
}

export const useWallet = () => useContext(WalletCtx);

/* ------------------------------ deposits ------------------------------ */

const GLIDE_CHAIN = CLUSTER === "devnet" ? "solana:103" : "solana:101";

const GLIDE_THEME = {
  colorScheme: "dark",
  colorModalBackdrop: "rgba(5, 6, 12, 0.55)",
  colorModalBackground: "#13141f",
  colorModalBorder: "#252838",
  colorBackgroundSecondary: "#1a1c2a",
  colorTextPrimary: "#e8e9f3",
  colorTextSecondary: "#8a8fa8",
  colorPrimaryButtonBackground: "#22c55e",
  buttonPrimaryBackground: "#22c55e",
  buttonPrimaryForeground: "#0b0c14",
  buttonPrimaryBorderColor: "#16a34a",
  buttonPrimaryBorderWidth: "1px",
  buttonSecondaryBackground: "#1a1c2a",
  buttonSecondaryBorderColor: "#2c3045",
  buttonSecondaryBorderWidth: "1px",
  colorAlertBackground: "#1a1c2a",
  colorAlertBorder: "#2c3045",
  colorAlertAccent: "#ffb800",
  modalBorderRadius: "20px",
  buttonPrimaryBorderRadius: "14px",
  buttonSecondaryBorderRadius: "14px",
};

/* Safety net while Glide's full-screen iframe loads: a close button above it and a watchdog that
 * removes it if the widget never reports that it opened. Both go away once Glide is up. */
const GLIDE_IFRAME_ID = "glide-deposit-iframe";
let glideWatchdog: ReturnType<typeof setTimeout> | null = null;

function removeGlideOverlay() {
  if (glideWatchdog) clearTimeout(glideWatchdog);
  glideWatchdog = null;
  document.getElementById("rb-glide-close")?.remove();
}

function closeGlide() {
  removeGlideOverlay();
  document.getElementById(GLIDE_IFRAME_ID)?.remove();
  document.body.classList.remove("glide-deposit-open");
}

function showGlideOverlay(onTimeout: () => void) {
  removeGlideOverlay();
  const btn = document.createElement("button");
  btn.id = "rb-glide-close";
  btn.type = "button";
  btn.textContent = "✕ Close";
  btn.setAttribute(
    "style",
    "position:fixed;top:12px;right:12px;z-index:1000000;padding:8px 14px;border-radius:12px;border:1px solid #252838;" +
      "background:#13141f;color:#e8e9f3;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.5)",
  );
  btn.onclick = closeGlide;
  document.body.appendChild(btn);
  glideWatchdog = setTimeout(() => {
    glideWatchdog = null;
    closeGlide();
    onTimeout();
  }, 20_000);
}

/**
 * Glide deposit modal: any token on any chain, card or exchange, arriving as USDC on Solana
 * straight into the player's own Privy embedded wallet.
 */
export function useDeposit(onDeposited?: () => void, onError?: (msg: string) => void) {
  const { me } = useApp();
  const { refresh } = useWallet();
  const cb = useRef(onDeposited);
  const errCb = useRef(onError);
  useEffect(() => {
    cb.current = onDeposited;
    errCb.current = onError;
  }, [onDeposited, onError]);
  const onSuccess = useCallback(() => {
    void refresh();
    // the RPC can lag the fulfilment by a few seconds
    setTimeout(() => void refresh(), 5_000);
    setTimeout(() => void refresh(), 15_000);
    cb.current?.();
  }, [refresh]);
  // the widget rendered: Glide has its own close button, so drop ours and the watchdog
  const onOpen = useCallback(() => removeGlideOverlay(), []);
  const onClose = useCallback(() => removeGlideOverlay(), []);
  const { openGlideDeposit } = useGlideDeposit({
    app: "rankedbet",
    recipient: me?.wallet ?? undefined,
    chainId: GLIDE_CHAIN,
    currencyId: "usd-coin",
    mode: "deposit",
    appMetadata: { name: "RankedBet" },
    theme: GLIDE_THEME,
    onOpen,
    onClose,
    onSuccess,
  });
  return {
    ready: !!me?.wallet,
    open: useCallback(() => {
      if (!me?.wallet) throw new Error("Your wallet is still being created. Try again in a second.");
      closeGlide(); // clear any stuck widget from an earlier attempt
      showGlideOverlay(() => (errCb.current ?? console.warn)("The deposit window didn't load. Please try again in a moment."));
      try {
        openGlideDeposit();
      } catch (e) {
        closeGlide();
        throw e;
      }
    }, [me?.wallet, openGlideDeposit]),
  };
}
