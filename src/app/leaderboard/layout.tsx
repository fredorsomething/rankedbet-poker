import { pageMeta } from "@/lib/seo";
export const metadata = pageMeta("Leaderboard", "Top players by total won, profit, level, hands won and balance.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
