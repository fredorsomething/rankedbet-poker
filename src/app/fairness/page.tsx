import { Suspense } from "react";
import Fairness from "@/components/Fairness";

export const metadata = { title: "Fairness", description: "Check any hand's shuffle and see the USDC held against player balances." };

export default function Page() {
  return (
    <Suspense>
      <Fairness />
    </Suspense>
  );
}
