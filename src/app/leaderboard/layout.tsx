import { pageMeta } from "@/lib/seo";
export const metadata = pageMeta("Leaderboard", "Top players by profit, hands won and level.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
