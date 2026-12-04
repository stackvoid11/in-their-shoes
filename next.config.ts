import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stop `next dev` from writing AI-agent instructions into AGENTS.md in the project root.
  agentRules: false,
  experimental: { agentUpgrade: false },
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
