import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev-only indicator sits bottom-left and covers the phone bottom nav's
  // Home tab in local E2E (next dev). No effect on production builds.
  devIndicators: false,
  // WCAG 2.4.2: with streaming metadata (the default for browsers), a server action that sets a
  // cookie (the reset-password request does) re-renders the route and removed <title> for good in
  // a fraction of the submits. The metadata here is static, so blocking metadata costs nothing and
  // keeps <title> in the first HTML. This matches every user agent, so none gets streamed metadata.
  htmlLimitedBots: /.*/,
};

export default nextConfig;
