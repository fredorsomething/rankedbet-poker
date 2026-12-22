import { ImageResponse } from "next/og";
import { CHIP, fmtUsd } from "@/lib/config";
import { getDef } from "@/lib/game";
import { C, CardBack, OG_SIZE, Wordmark, ogFonts } from "../../_og/shared";

export const alt = "Poker table invite on rankedbet.com";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Share card for a table link. Private tables read as an invite with a Join button. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const [fonts, def] = await Promise.all([ogFonts(), getDef((await params).id).catch(() => null)]);
  const invite = !!def?.private;
  const plo = def?.game === "plo";
  const blinds = !def ? "" : def.currency === "chips" ? `${def.sb / CHIP}/${def.bb / CHIP} free chips` : `${fmtUsd(def.sb)}/${fmtUsd(def.bb)} USDC`;
  const game = !def ? "" : `${plo ? "Pot-Limit Omaha" : "No-Limit Hold'em"} · ${def.maxSeats === 2 ? "Heads-up" : `${def.maxSeats}-max`}`;
  const title = invite ? "You've been invited to a private game" : def ? `${def.name} is open` : "Poker on rankedbet.com";
  const sub = invite ? `${def!.host ?? "A friend"} is hosting ${def!.name.replace(/^.*'s /, "")}` : game;
  const cards = plo ? [-15, -5, 5, 15] : [-8, 8];

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: C.bg, fontFamily: "Rubik", color: "white", padding: 64 }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", paddingRight: 32 }}>
        <Wordmark size={30} />
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 62, fontWeight: 700, lineHeight: 1.05, letterSpacing: -1.5, maxWidth: 640 }}>{title}</div>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 500, color: "#d6d8e8" }}>{sub}</div>
          {def && <div style={{ display: "flex", fontSize: 26, fontWeight: 500, color: C.muted }}>{invite ? `${game} · ${blinds}` : blinds}</div>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 700,
              color: "#2a1700",
              background: "linear-gradient(180deg, #ffc94d, #f5a524)",
              border: "2px solid #ffe08a",
              borderRadius: 14,
              padding: "16px 34px",
            }}
          >
            {invite ? "Join table" : "Play now"}
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 500, color: C.green }}>No KYC · No rake</div>
        </div>
      </div>
      {/* a small table, as it looks in the game */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 400 }}>
        <div
          style={{
            display: "flex",
            width: 380,
            height: 500,
            borderRadius: 190,
            border: "14px solid #4a2c17",
            background: "radial-gradient(ellipse at 50% 45%, #1f7a43 0%, #156535 55%, #0f4d28 100%)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ display: "flex" }}>
            {cards.map((r, i) => (
              <div key={i} style={{ display: "flex", marginLeft: i ? (plo ? -46 : -30) : 0 }}>
                <CardBack w={plo ? 92 : 104} rotate={r} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>,
    { ...size, fonts },
  );
}
