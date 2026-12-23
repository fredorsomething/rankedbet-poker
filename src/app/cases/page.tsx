import Cases from "@/components/Cases";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Cases", "Open cases with free chips. Every prize and its exact odds are listed, and you can check every roll.");

export default function Page() {
  return <Cases />;
}
