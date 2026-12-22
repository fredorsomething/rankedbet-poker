import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Shared bits for the share images (Open Graph / X cards). */
export const OG_SIZE = { width: 1200, height: 630 };

const root = join(process.cwd(), "src/app");
export async function ogFonts() {
  const [bold, medium] = await Promise.all([
    readFile(join(root, "fonts/rubik-latin-700-normal.woff")),
    readFile(join(root, "fonts/rubik-latin-500-normal.woff")),
  ]);
  return [
    { name: "Rubik", data: bold, weight: 700 as const, style: "normal" as const },
    { name: "Rubik", data: medium, weight: 500 as const, style: "normal" as const },
  ];
}

export async function bannerDataUri() {
  const b = await readFile(join(root, "_og/banner.jpg"));
  return `data:image/jpeg;base64,${b.toString("base64")}`;
}

export const C = { bg: "#0b0c14", panel: "#14151f", line: "#262838", muted: "#9a9db5", gold: "#ffb800", green: "#22c55e" };

let _mark: string | null = null;
/** The RB mark as a data URI (read once). */
export function markDataUri() {
  if (!_mark) _mark = `data:image/png;base64,${readFileSync(join(process.cwd(), "src/app/_og/mark.png")).toString("base64")}`;
  return _mark;
}

export function Wordmark({ size = 34 }: { size?: number }) {
  const m = Math.round(size * 1.35);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.35), fontSize: size, fontWeight: 700, letterSpacing: -0.5, color: "white" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={markDataUri()} width={m} height={m} alt="" />
      <div style={{ display: "flex" }}>
        rankedbet<span style={{ color: C.gold }}>.com</span>
      </div>
    </div>
  );
}

/** Face-down card like the ones on our tables. */
export function CardBack({ w = 86, rotate = 0 }: { w?: number; rotate?: number }) {
  const h = Math.round(w * 1.38);
  return (
    <div
      style={{
        display: "flex",
        width: w,
        height: h,
        borderRadius: 12,
        background: "repeating-linear-gradient(135deg, #7c4dff 0px, #7c4dff 12px, #6a3df0 12px, #6a3df0 24px)",
        border: "4px solid #b9a2ff",
        alignItems: "center",
        justifyContent: "center",
        color: "white",
        fontSize: Math.round(w * 0.3),
        fontWeight: 700,
        transform: `rotate(${rotate}deg)`,
        boxShadow: "0 10px 24px rgba(0,0,0,.45)",
      }}
    >
      RB
    </div>
  );
}
