import { notFound } from "next/navigation";
import { TABLES } from "@/lib/config";
import PokerTable from "@/components/PokerTable";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const def = TABLES.find((t) => t.id === id);
  if (!def) notFound();
  return (
    <div className="h-[calc(100dvh-94px)]">
      <PokerTable def={def} />
    </div>
  );
}
