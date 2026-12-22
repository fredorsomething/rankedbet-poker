import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "rankedbet.com: NLH and PLO poker on Solana for USDC. No rake, no KYC.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const dir = join(process.cwd(), "src/app/fonts");
  const [bold, medium] = await Promise.all([readFile(join(dir, "rubik-latin-700-normal.woff")), readFile(join(dir, "rubik-latin-500-normal.woff"))]);
  const pill = { display: "flex", padding: "10px 22px", borderRadius: 12, background: "#1a1d2b", border: "2px solid #2a2e42", color: "#e6e7f0" };
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 80px",
        background: "radial-gradient(ellipse at 75% 60%, #14532d 0%, #0d2a1c 38%, #0b0c14 72%)",
        fontFamily: "Rubik",
        color: "white",
      }}
    >
      <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
        rankedbet<span style={{ color: "#ffb800" }}>.com</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", fontSize: 92, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>Poker on Solana.</div>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 500, color: "#a6a9c2" }}>No rake. No KYC. Cash out to your wallet.</div>
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 28, fontWeight: 500 }}>
        <div style={pill}>Hold&apos;em</div>
        <div style={pill}>Omaha</div>
        <div style={pill}>USDC</div>
        <div style={pill}>Free chips</div>
        <div style={pill}>Private rooms</div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Rubik", data: bold, weight: 700, style: "normal" },
        { name: "Rubik", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
