// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Keeps README.md in step with the code: the sections T19 requires, the npm scripts, the
 * environment variables and the Node version. Vitest runs from the repo root.
 */
const root = process.cwd();
const read = (file: string) => readFileSync(resolve(root, file), "utf8");

const readme = read("README.md");
const scripts = Object.keys(
  (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts,
);
const envNames = [...read(".env.example").matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]);
const nodeVersion = read(".nvmrc").trim();

const REQUIRED_HEADINGS = [
  "Overview",
  "Tech stack",
  "Installation",
  "Environment variables",
  "Supabase setup",
  "Database migrations",
  "Local development",
  "Testing",
  "Deployment",
];

function h2Headings(md: string): string[] {
  return [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
}

/** The text from one H2 heading to the next (or the end of the file). */
function section(md: string, title: string): string {
  const start = md.search(new RegExp(`^## ${title}\\s*$`, "m"));
  if (start === -1) return "";
  const rest = md.slice(start).replace(/^## .+\n/, "");
  const next = rest.search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next);
}

/** The script name an `npm` command in the README stands for. */
function scriptCommand(script: string): string {
  if (script === "test") return "npm test";
  if (script === "start") return "npm start";
  return `npm run ${script}`;
}

describe("README.md", () => {
  it("has the nine required sections, in order", () => {
    expect(h2Headings(readme)).toEqual(REQUIRED_HEADINGS);
  });

  it("only shows npm commands that exist in package.json", () => {
    const shown = [
      ...[...readme.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1]),
      ...(/npm test\b/.test(readme) ? ["test"] : []),
      ...(/npm start\b/.test(readme) ? ["start"] : []),
    ];
    for (const name of shown) expect(scripts, `npm run ${name}`).toContain(name);
  });

  it("shows every package.json script", () => {
    for (const name of scripts) {
      expect(readme, `${scriptCommand(name)} is missing from the README`).toContain(
        scriptCommand(name),
      );
    }
  });

  it("names every variable from .env.example, and no other NEXT_PUBLIC_ variable", () => {
    const envSection = section(readme, "Environment variables");
    for (const name of envNames) expect(envSection, name).toContain(name);
    const shown = [...readme.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)].map((m) => m[0]);
    for (const name of shown) expect(envNames, name).toContain(name);
  });

  it("says the app never uses the Supabase service-role key", () => {
    expect(section(readme, "Environment variables")).toContain("service-role key");
  });

  it("names the Node version from .nvmrc", () => {
    expect(readme).toContain(`Node ${nodeVersion}`);
  });

  it("links only to files that exist", () => {
    const links = [...readme.matchAll(/\]\(([^)\s]+)\)/g)]
      .map((m) => m[1])
      .filter((href) => !/^(https?:|mailto:|#)/.test(href))
      .map((href) => href.split("#")[0]);
    for (const href of links) {
      expect(existsSync(resolve(root, dirname("README.md"), href)), href).toBe(true);
    }
  });

  it("holds no secrets", () => {
    expect(readme).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(readme).not.toMatch(/sb_(secret|publishable)_/);
    expect(readme).not.toMatch(/\bre_[A-Za-z0-9_]{10,}/);
    expect(readme).not.toMatch(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
  });

  it("marks Deployment as owner-only (T20) and includes the free-tier pause note", () => {
    const deployment = section(readme, "Deployment");
    expect(deployment).toContain("Agents never");
    expect(deployment).toContain("T20");
    expect(deployment).toContain("pause");
  });
});
