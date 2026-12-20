import { Suspense } from "react";
import Fairness from "@/components/Fairness";

export default function Page() {
  return (
    <Suspense>
      <Fairness />
    </Suspense>
  );
}
