// @vitest-environment node
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("next.config headers", () => {
  it("keeps the wall display out of search engines, referrers and caches", async () => {
    const rules = await nextConfig.headers?.();
    // `:path*` covers the page and its snapshot; e2e/display.spec.ts checks the real responses.
    expect(rules).toEqual([
      {
        source: "/display/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ]);
  });
});
