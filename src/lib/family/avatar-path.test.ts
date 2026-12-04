import { describe, expect, it } from "vitest";
import { buildAvatarPath, isFamilyAvatarPath } from "./avatar-path";

const FAMILY = "00000000-0000-4000-8000-0000000000f1";
const OTHER = "00000000-0000-4000-8000-0000000000f2";
const FILE = "00000000-0000-4000-8000-0000000000aa";

describe("buildAvatarPath", () => {
  it.each([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ])("puts a %s photo under the family folder with a .%s extension", (mime, ext) => {
    const path = buildAvatarPath(FAMILY, mime);
    expect(path).toMatch(new RegExp(`^${FAMILY}/[0-9a-f-]{36}\\.${ext}$`));
  });

  it("gives a new file name each time", () => {
    expect(buildAvatarPath(FAMILY, "image/png")).not.toBe(buildAvatarPath(FAMILY, "image/png"));
  });

  it("refuses a type that is not allowed", () => {
    expect(() => buildAvatarPath(FAMILY, "image/gif")).toThrow();
  });
});

describe("isFamilyAvatarPath", () => {
  it("accepts a path in the family's own folder", () => {
    expect(isFamilyAvatarPath(`${FAMILY}/${FILE}.png`, FAMILY)).toBe(true);
    expect(isFamilyAvatarPath(`${FAMILY}/${FILE}.jpg`, FAMILY)).toBe(true);
    expect(isFamilyAvatarPath(`${FAMILY}/${FILE}.webp`, FAMILY)).toBe(true);
  });

  it.each([
    ["another family's folder", `${OTHER}/${FILE}.png`],
    ["a nested folder", `${FAMILY}/sub/${FILE}.png`],
    ["a parent segment", `${FAMILY}/../${OTHER}/${FILE}.png`],
    ["a leading slash", `/${FAMILY}/${FILE}.png`],
    ["a disallowed extension", `${FAMILY}/${FILE}.gif`],
    ["no extension", `${FAMILY}/${FILE}`],
    ["a non-uuid file name", `${FAMILY}/photo.png`],
    ["an empty string", ""],
    ["a trailing newline", `${FAMILY}/${FILE}.png\n`],
  ])("refuses %s", (_label, path) => {
    expect(isFamilyAvatarPath(path, FAMILY)).toBe(false);
  });

  it("refuses when the family id is not a uuid", () => {
    expect(isFamilyAvatarPath("x/y.png", "x")).toBe(false);
  });
});
