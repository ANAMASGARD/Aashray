import { withWorkflow } from "workflow/next";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The idle development badge covers the bottom-left navigation button.
  devIndicators: false,
  // Preserve the request origin for Clerk rewrites on IPv4 loopback.
  skipProxyUrlNormalize: true,
  serverExternalPackages: [
    "@google/adk",
    "@google/genai",
    "gnani-adk",
    "pg",
    "grammy",
  ],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withWorkflow(nextConfig);
