import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev-only indicator sits bottom-left and covers the phone bottom nav's
  // Home tab in local E2E (next dev). No effect on production builds.
  devIndicators: false,
};

export default nextConfig;
