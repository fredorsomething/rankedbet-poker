"use client";

import { useSignTransaction, useWallets } from "@privy-io/react-auth/solana";
import { createContext, useCallback, useContext, useState } from "react";
import { PRIVY_SOLANA_CHAIN } from "@/lib/config";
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
  atTables: { tableId: string; name: string; stack: number; inPot: number }[];
  payouts: { id: string; amount: number; reason: string; status: string; signature: string | null; created_at: string }[];
  deposits: { id: string; table_id: string; amount: number; status: string; signature: string | null; created_at: string }[];
  withdrawals: { id: string; destination: string; amount: number; status: string; signature: string | null; created_at: string }[];
};

const WalletCtx = createContext<{ info: WalletInfo | null; refresh: () => Promise<void> }>({ info: null, refresh: async () => {} });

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
  return <WalletCtx.Provider value={{ info, refresh }}>{children}</WalletCtx.Provider>;
}

export const useWallet = () => useContext(WalletCtx);
