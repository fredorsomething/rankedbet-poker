import { ImageResponse } from "next/og";
import { C, OG_SIZE, Wordmark, bannerDataUri, ogFonts } from "./_og/shared";

export const alt = "rankedbet.com: Hold'em and Omaha for USDC on Solana. No KYC, no rake.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const [fonts, banner] = await Promise.all([ogFonts(), bannerDataUri()]);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, fontFamily: "Rubik", color: "white" }}>
      <img src={banner} width={1200} height={427} alt="" />
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 56px", borderTop: `2px solid ${C.line}` }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>Hold&apos;em and Omaha for USDC</div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: C.muted }}>No KYC · No rake · Cash out to your own wallet</div>
        </div>
        <Wordmark size={32} />
      </div>
    </div>,
    { ...size, fonts },
  );
}
