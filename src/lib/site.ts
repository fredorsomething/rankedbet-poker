/** Public site / legal details. Override with env vars once the operating entity is set up. */
export const SITE = {
  name: "RankedBet",
  domain: "rankedbet.com",
  /** Legal name of the operator, e.g. "RankedBet Ltd". */
  operator: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "RankedBet",
  /** Registered address of the operator (shown in the footer and Terms when set). */
  address: process.env.NEXT_PUBLIC_LEGAL_ADDRESS || "",
  /** Governing law / courts, e.g. "the Republic of Cyprus". */
  jurisdiction: process.env.NEXT_PUBLIC_LEGAL_JURISDICTION || "",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@rankedbet.com",
  socials: {
    x: process.env.NEXT_PUBLIC_X_URL || "",
    discord: process.env.NEXT_PUBLIC_DISCORD_URL || "",
  },
  termsUpdated: "December 20, 2026",
  privacyUpdated: "December 20, 2026",
  helpUrl: "https://www.begambleaware.org/",
};
