import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Backstop: production builds drop any console call except error and warn.
  compiler: {
    removeConsole: { exclude: ["error", "warn"] },
  },
  typescript: {
    ignoreBuildErrors: true
  },
} as any; // allow extra keys

(nextConfig as any).eslint = {
  ignoreDuringBuilds: true,
};

export default nextConfig;
