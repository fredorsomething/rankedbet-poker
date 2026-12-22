import { notFound } from "next/navigation";
import { getDef } from "@/lib/game";
import { CHIP, GAME_NAMES, fmtUsd } from "@/lib/config";
import PokerTable from "@/components/PokerTable";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const def = await getDef((await params).id).catch(() => null);
  if (!def) return { title: "Table not found" };
  const stakes = def.currency === "chips" ? `${def.sb / CHIP}/${def.bb / CHIP} free chips` : `${fmtUsd(def.sb)}/${fmtUsd(def.bb)} USDC`;
  const what = `${GAME_NAMES[def.game]}, ${stakes}, ${def.maxSeats === 2 ? "heads-up" : `${def.maxSeats}-max`}`;
  return def.private
    ? { title: `Private table: ${def.name}`, description: `${def.host ?? "A friend"} invited you to a private table. ${what}.`, robots: { index: false } }
    : { title: def.name, description: `${what}. No rake.` };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const def = await getDef(id).catch(() => null);
  if (!def) notFound();
  return (
    <div className="table-page">
      <PokerTable def={def} />
    </div>
  );
}
