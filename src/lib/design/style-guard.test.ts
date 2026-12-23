// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { findStyleViolations } from "./style-rules";

/**
 * The folders that follow DESIGN.md: every route and component folder. A new component folder
 * is added here, so it follows the design system from its first commit.
 */
const RESTYLED_PATHS = [
  "src/app",
  "src/components/ui",
  "src/components/layout",
  "src/components/auth",
  "src/components/family",
  "src/components/settings",
  "src/components/calendar",
  "src/components/events",
  "src/components/home",
  "src/components/members",
  "src/components/display",
  "src/components/reminders",
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
  });
}

describe("style rules", () => {
  it.each([
    ["a raw hex color", `const c = "#ff00aa";`],
    ["a short hex color", `<div style={{ color: "#fff" }} />`],
    ["an rgb() literal", `const c = "rgb(0 0 0)";`],
    ["an oklch() literal", `const c = "oklch(0.5 0.1 20)";`],
    ["a palette class", `<p className="text-white" />`],
    ["a numbered palette class", `<p className="hover:bg-gray-500" />`],
    ["an arbitrary px value", `<p className="text-[11px]" />`],
    ["an arbitrary color value", `<p className="bg-[#123456]" />`],
    ["a shadow", `<div className="p-4 shadow-sm" />`],
    ["a bare shadow", `<div className="shadow" />`],
    ["the default radius", `<div className="rounded border" />`],
    ["a default radius step", `<div className="sm:rounded-xl" />`],
    ["a side radius step", `<div className="rounded-t-lg" />`],
    ["a text size above 3xl", `<h1 className="text-4xl" />`],
    ["a drop shadow", `<div className="drop-shadow-md" />`],
    ["a shadow that only starts like the float one", `<div className="shadow-floaty" />`],
    ["the dark variant", `<div className="bg-surface dark:bg-background" />`],
    ["the old display font", `<h2 className="font-display text-lg" />`],
    ["the heading font", `<h2 className="md:font-heading" />`],
    ["the dark variant after another variant", `<div className="md:dark:text-foreground" />`],
  ])("flags %s", (_label, source) => {
    expect(findStyleViolations(source, "x.tsx")).not.toEqual([]);
  });

  it.each([
    ["the two radii and full", `<div className="rounded-control rounded-t-panel sm:rounded-panel rounded-full" />`],
    ["a radius reset on one side", `<div className="rounded-control rounded-l-none sm:rounded-none" />`],
    ["semantic color classes", `<p className="bg-primary text-primary-foreground border-input" />`],
    ["a dvh arbitrary value", `<dialog className="max-h-[90dvh]" />`],
    ["an issue number in a comment", `// Restyled in #123 for the redesign\nconst a = 1;`],
    ["a block comment with a hex", `/* was #ffffff */\nconst a = 1;`],
    ["the 3xl text step", `<h2 className="md:text-3xl" />`],
    ["words that contain the banned names", `const shadowed = "rounded-full"; const background = 1;`],
    ["the one floating shadow", `<button className="rounded-full shadow-float" />`],
    ["the floating shadow behind a variant", `<button className="md:shadow-float" />`],
    ["a word that starts with dark", `const darken = 1; const darkMode = "x";`],
    ["the sans and mono fonts and words that contain display", `<p className="font-sans font-mono font-extrabold" data-display="x" />`],
  ])("allows %s", (_label, source) => {
    expect(findStyleViolations(source, "x.tsx")).toEqual([]);
  });

  it("reports the line of each violation", () => {
    const [violation] = findStyleViolations(`const a = 1;\n<p className="text-white" />`, "x.tsx");
    expect(violation).toMatchObject({ file: "x.tsx", line: 2 });
  });
});

describe.each(RESTYLED_PATHS)("%s follows DESIGN.md", (dir) => {
  it("has no raw colors, px values, palette classes, shadows, dark variants, display fonts, default radii or oversized text", () => {
    const violations = sourceFiles(join(process.cwd(), dir)).flatMap((path) =>
      findStyleViolations(readFileSync(path, "utf8"), relative(process.cwd(), path)),
    );
    expect(violations.map((v) => `${v.file}:${v.line} ${v.rule}: ${v.match}`)).toEqual([]);
  });
});
