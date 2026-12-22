import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";

const rubik = Rubik({ subsets: ["latin"], variable: "--font-rubik" });

const DESCRIPTION = "Play No-Limit Hold'em and Pot-Limit Omaha for USDC on Solana, or with free chips. No rake, no KYC. Your money stays in your own wallet.";

export const metadata: Metadata = {
  metadataBase: new URL("https://rankedbet.com"),
  title: { default: "rankedbet.com · Poker on Solana", template: "%s · rankedbet.com" },
  description: DESCRIPTION,
  applicationName: "rankedbet.com",
  keywords: ["poker", "Solana poker", "USDC poker", "crypto poker", "Texas Hold'em", "Omaha", "PLO", "no KYC poker", "no rake poker"],
  openGraph: {
    type: "website",
    url: "/",
    siteName: "rankedbet.com",
    title: "rankedbet.com · Poker on Solana",
    description: "Hold'em and Omaha for USDC or free chips. No rake, no KYC.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    site: "@rankedbet",
    title: "rankedbet.com · Poker on Solana",
    description: "Hold'em and Omaha for USDC or free chips. No rake, no KYC.",
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // stops iOS zooming in when you tap the chat box, which pushed Send off screen
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0c14",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={rubik.variable}>
      <body className="antialiased">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
