import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // the commit this build came from, linked on /fairness
  env: { NEXT_PUBLIC_COMMIT: process.env.VERCEL_GIT_COMMIT_SHA || "" },
  // fonts and art read from disk by the share-image routes
  outputFileTracingIncludes: {
    "/table/[id]/opengraph-image": ["./src/app/fonts/**", "./src/app/_og/**"],
    "/opengraph-image": ["./src/app/fonts/**", "./src/app/_og/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
