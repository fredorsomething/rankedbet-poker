/** Public site / legal details. Override with env vars once the operating entity is set up. */
export const SITE = {
  name: "rankedbet.com",
  domain: "rankedbet.com",
  /** Legal name of the operator, e.g. "Example Ltd"; falls back to the site name. */
  operator: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "rankedbet.com",
  /** Registered address of the operator (shown in the footer and Terms when set). */
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || "",
  /** Governing law and seat of disputes. */
  jurisdiction: process.env.NEXT_PUBLIC_LEGAL_JURISDICTION || "the Republic of Cyprus",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@rankedbet.com",
  /** Public source code. */
  repo: "https://github.com/fredorsomething/rankedbet-poker",
  socials: {
    x: process.env.NEXT_PUBLIC_X_URL || "https://x.com/rankedbet",
    discord: process.env.NEXT_PUBLIC_DISCORD_URL || "https://discord.gg/HmJqfhvvyD",
  },
  termsUpdated: "December 22, 2026",
  privacyUpdated: "December 22, 2026",
  helpUrl: "https://www.begambleaware.org/",
};
