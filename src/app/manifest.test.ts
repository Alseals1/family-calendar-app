// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/copy";
import manifest from "./manifest";

/** Width and height from a PNG's header. */
function pngSize(file: string): [number, number] {
  const bytes = readFileSync(resolve(process.cwd(), file));
  expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe("the installable app (T24)", () => {
  it("opens Home in its own window, which an iPhone needs for push", () => {
    expect(manifest()).toMatchObject({ name: APP_NAME, id: "/", start_url: "/home", display: "standalone" });
  });

  it("lists icons that exist at the size they claim", () => {
    const icons = manifest().icons ?? [];
    expect(new Set(icons.map((icon) => icon.sizes))).toEqual(new Set(["192x192", "512x512"]));
    expect(icons.some((icon) => icon.purpose === "maskable")).toBe(true);
    for (const icon of icons) expect(pngSize(`public${icon.src}`).join("x")).toBe(icon.sizes);
    expect(pngSize("src/app/apple-icon.png")).toEqual([180, 180]);
  });
});
