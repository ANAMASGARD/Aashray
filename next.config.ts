import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Preserve the request origin for Clerk rewrites on IPv4 loopback.
  skipProxyUrlNormalize: true,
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

export default nextConfig;
