import MultiTable from "@/components/MultiTable";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta("Multi-table", "Play several tables at once.");

export default function Page() {
  return (
    <div className="h-full">
      <MultiTable />
    </div>
  );
}
