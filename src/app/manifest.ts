import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "rankedbet.com",
    short_name: "rankedbet",
    description: "No-KYC, no-rake poker on Solana. Hold'em and Omaha for USDC or free chips.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0c14",
    theme_color: "#0b0c14",
    icons: [
      { src: "/logo-192.png", sizes: "192x192", type: "image/png" },
      { src: "/logo-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
