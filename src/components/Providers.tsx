"use client";

import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createSolanaRpc, createSolanaRpcSubscriptions } from "@solana/kit";
import { CLUSTER, PRIVY_APP_ID, PRIVY_SOLANA_CHAIN } from "@/lib/config";

const PUBLIC_RPC = CLUSTER === "devnet" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com";
// The wallet's RPC reads go through our own /api/rpc (the public endpoint blocks browsers, and the
// provider key stays on the server). Subscriptions aren't used: we broadcast server-side.
const WALLET_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || `${typeof window === "undefined" ? "https://rankedbet.com" : window.location.origin}/api/rpc`;
const solanaRpcs = {
  [PRIVY_SOLANA_CHAIN]: {
    rpc: createSolanaRpc(WALLET_RPC),
    rpcSubscriptions: createSolanaRpcSubscriptions(PUBLIC_RPC.replace(/^http/, "ws")),
    blockExplorerUrl: "https://solscan.io",
  },
};

export type Me = {
  id: string;
  username: string | null;
  avatar: string;
  wallet: string | null;
  xp: number;
  badges: string[];
  handsPlayed: number;
  handsWon: number;
  netProfit: number;
  biggestPot: number;
  dailyStreak: number;
  lastDaily: string | null;
  playChips: number;
  chipsClaimable: boolean;
  hideBalance: boolean;
  owner: boolean;
};

type Ctx = {
  ready: boolean;
  authenticated: boolean;
  me: Me | null;
  refreshMe: () => Promise<void>;
  setMe: (m: Me) => void;
  api: <T = unknown>(path: string, init?: RequestInit & { json?: unknown }) => Promise<T>;
  login: () => void;
  logout: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

function AppState({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, getAccessToken, login, logout } = usePrivy();
  const [me, setMe] = useState<Me | null>(null);

  const api = useCallback(
    async <T,>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      if (authenticated) {
        const t = await getAccessToken().catch(() => null);
        if (t) headers.set("Authorization", `Bearer ${t}`);
      }
      let reqBody = init.body;
      if (init.json !== undefined) {
        headers.set("Content-Type", "application/json");
        reqBody = JSON.stringify(init.json);
      }
      const res = await fetch(path, { ...init, headers, body: reqBody, cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      return data as T;
    },
    [authenticated, getAccessToken],
  );

  const refreshMe = useCallback(async () => {
    if (!authenticated) {
      setMe(null);
      return;
    }
    try {
      const r = await api<{ me: Me }>("/api/me", { method: "POST" });
      setMe(r.me);
    } catch (e) {
      console.error(e);
    }
  }, [api, authenticated]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => void refreshMe(), 0);
    return () => clearTimeout(t);
  }, [ready, authenticated, refreshMe]);

  // the embedded wallet is created right after login; re-sync until we see it
  useEffect(() => {
    if (!me || me.wallet) return;
    const t = setTimeout(() => void refreshMe(), 2500);
    return () => clearTimeout(t);
  }, [me, refreshMe]);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      authenticated,
      me,
      refreshMe,
      setMe,
      api,
      login: () => login(),
      logout: async () => {
        await logout();
        setMe(null);
      },
    }),
    [ready, authenticated, me, refreshMe, api, login, logout],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  if (!PRIVY_APP_ID) {
    return <div className="p-10 text-center">Missing NEXT_PUBLIC_PRIVY_APP_ID</div>;
  }
  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        appearance: {
          theme: "dark",
          accentColor: "#8b5cf6",
          walletChainType: "solana-only",
          landingHeader: "Sign in to rankedbet.com",
          logo: "/logo-192.png",
          loginMessage: "No KYC. No rake. Your chips stay in your wallet.",
        },
        embeddedWallets: {
          solana: { createOnLogin: "all-users" },
          ethereum: { createOnLogin: "off" },
          showWalletUIs: false,
        },
        solana: { rpcs: solanaRpcs },
      }}
    >
      <AppState>{children}</AppState>
    </PrivyProvider>
  );
}
