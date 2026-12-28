import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["ws"],
  // The 3D engine manages its own WebGL lifecycle, so avoid double-mounting effects in dev.
  reactStrictMode: false,
};

export default nextConfig;
