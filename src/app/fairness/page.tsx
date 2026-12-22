import { Suspense } from "react";
import Fairness from "@/components/Fairness";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Fairness", "Check any hand's shuffle and see the USDC held against player balances.");

export default function Page() {
  return (
    <Suspense>
      <Fairness />
    </Suspense>
  );
}
