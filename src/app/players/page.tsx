import Players from "@/components/Players";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Players", "Every player on rankedbet.com, A to Z, with the all-time profit leaderboard.");

export default function Page() {
  return <Players />;
}
