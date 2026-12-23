import Blackjack from "@/components/Blackjack";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Blackjack", "Free-chip blackjack. Blackjack pays 3 to 2, dealer stands on 17, and you can check every deal.");

export default function Page() {
  return <Blackjack />;
}
