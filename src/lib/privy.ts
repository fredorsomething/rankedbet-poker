import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID || "";
const APP_SECRET = process.env.PRIVY_APP_SECRET || "";

const jwks = APP_ID ? createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${APP_ID}/jwks.json`)) : null;

/** Verify a Privy access token; returns the Privy user id (did:privy:...). */
export async function verifyPrivyToken(token: string): Promise<string> {
  if (!jwks) throw new Error("Privy app id not configured");
  const { payload } = await jwtVerify(token, jwks, { issuer: "privy.io", audience: APP_ID });
  if (!payload.sub) throw new Error("Invalid token");
  return payload.sub;
}

function headers() {
  return {
    Authorization: `Basic ${Buffer.from(`${APP_ID}:${APP_SECRET}`).toString("base64")}`,
    "privy-app-id": APP_ID,
    "Content-Type": "application/json",
  };
}

type LinkedAccount = {
  type: string;
  address?: string;
  chain_type?: string;
  wallet_client_type?: string;
  connector_type?: string;
  email?: string;
  username?: string;
  name?: string;
};

export async function privyGetUser(userId: string): Promise<{ id: string; linked_accounts: LinkedAccount[] }> {
  const res = await fetch(`https://api.privy.io/v1/users/${encodeURIComponent(userId)}`, { headers: headers(), cache: "no-store" });
  if (!res.ok) throw new Error(`Privy user lookup failed (${res.status})`);
  return res.json();
}

/** The user's Privy embedded Solana wallet address, if they have one. */
export async function embeddedSolanaWallet(userId: string): Promise<string | null> {
  const u = await privyGetUser(userId);
  const w = u.linked_accounts.find(
    (a) => a.type === "wallet" && a.chain_type === "solana" && (a.wallet_client_type === "privy" || a.connector_type === "embedded"),
  );
  return w?.address ?? null;
}

export async function privyCreateSolanaWallet(): Promise<{ id: string; address: string }> {
  const res = await fetch("https://api.privy.io/v1/wallets", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ chain_type: "solana" }),
  });
  if (!res.ok) throw new Error(`Privy wallet creation failed (${res.status}): ${await res.text()}`);
  const j = await res.json();
  return { id: j.id, address: j.address };
}

export async function privySignSolanaTransaction(walletId: string, txBase64: string): Promise<string> {
  const res = await fetch(`https://api.privy.io/v1/wallets/${walletId}/rpc`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ method: "signTransaction", params: { transaction: txBase64, encoding: "base64" } }),
  });
  if (!res.ok) throw new Error(`Privy signing failed (${res.status}): ${await res.text()}`);
  const j = await res.json();
  const signed = j?.data?.signed_transaction;
  if (!signed) throw new Error("Privy signing returned no transaction");
  return signed;
}

export const EARN_VAULT_ID = process.env.PRIVY_EARN_VAULT_ID || "c9sqq4jk96fa90w1wsrim8mp";

export type VaultDetails = {
  id: string;
  name?: string;
  provider?: string;
  caip2?: string;
  vault_address?: string;
  asset_address?: string;
  user_apy?: number | null;
  [k: string]: unknown;
};

/** Privy Earn vault details (APY in basis points, chain as CAIP-2). */
export async function privyGetVault(vaultId = EARN_VAULT_ID): Promise<VaultDetails> {
  const res = await fetch(`https://api.privy.io/v1/earn/ethereum/vaults/${encodeURIComponent(vaultId)}`, {
    headers: headers(),
    next: { revalidate: 300 },
  });
  if (!res.ok) throw new Error(`Privy vault lookup failed (${res.status}): ${await res.text()}`);
  return res.json();
}
