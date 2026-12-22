import { notFound } from "next/navigation";
import { getDef } from "@/lib/game";
import { CHIP, GAME_NAMES, fmtUsd } from "@/lib/config";
import PokerTable from "@/components/PokerTable";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const def = await getDef((await params).id).catch(() => null);
  if (!def) return { title: "Table not found" };
  const stakes = def.currency === "chips" ? `${def.sb / CHIP}/${def.bb / CHIP} free chips` : `${fmtUsd(def.sb)}/${fmtUsd(def.bb)} USDC`;
  const what = `${GAME_NAMES[def.game]}, ${stakes}, ${def.maxSeats === 2 ? "heads-up" : `${def.maxSeats}-max`}`;
  return def.private
    ? pageMeta("You've been invited to a private game", `${def.host ?? "A friend"} is hosting ${what}. Tap to join. No KYC, no rake.`, {
        title: { absolute: "You've been invited to a private game · rankedbet.com" },
        robots: { index: false },
      })
    : pageMeta(`${def.name} · ${def.game === "plo" ? "Omaha" : "Hold'em"} table`, `${what}. Sit down in seconds. No KYC, no rake.`);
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
