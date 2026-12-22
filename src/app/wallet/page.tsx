import WalletPage from "@/components/WalletPage";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Wallet", "Your Solana wallet: balance, deposits, withdrawals and savings.");

export default function Page() {
  return <WalletPage />;
}
