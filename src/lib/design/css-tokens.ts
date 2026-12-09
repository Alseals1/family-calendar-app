function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The text of every `<selector> { ... }` block, without nested blocks. */
function topLevelBlockBodies(css: string, selector: string): string[] {
  const opener = new RegExp(String.raw`(?:^|[\s}])${escapeRegExp(selector)}\s*\{`, "g");
  const bodies: string[] = [];
  for (const match of css.matchAll(opener)) {
    let depth = 1;
    let body = "";
    for (let i = match.index + match[0].length; i < css.length && depth > 0; i++) {
      const char = css[i];
      if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (depth === 1) body += char;
    }
    bodies.push(body);
  }
  return bodies;
}

const DECLARATION = /(--[\w*-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g;
const SINGLE_VAR = /^var\(\s*(--[\w-]+)\s*\)$/;

/**
 * Reads the custom properties declared directly in a CSS block, for example `:root`, `@theme` or
 * `@theme inline`, as a name to value map. Comments and nested blocks are skipped. A value that is
 * exactly `var(--x)` is resolved one level when the same block defines `--x`.
 */
export function readCustomProperties(css: string, selector: string): Map<string, string> {
  const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const raw = new Map<string, string>();
  for (const body of topLevelBlockBodies(uncommented, selector)) {
    for (const [, name, value] of body.matchAll(DECLARATION)) raw.set(name, value);
  }
  const resolved = new Map<string, string>();
  for (const [name, value] of raw) {
    const reference = SINGLE_VAR.exec(value)?.[1];
    resolved.set(name, reference && raw.has(reference) ? (raw.get(reference) as string) : value);
  }
  return resolved;
}

const DARK_MEDIA = /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{/g;
const MAX_ALIAS_HOPS = 5;

/** Splits `css` into the text outside every dark media block and the bodies of those blocks. */
function splitDarkMedia(css: string): { outside: string; darkBodies: string[] } {
  let outside = "";
  const darkBodies: string[] = [];
  let cursor = 0;
  for (const match of css.matchAll(DARK_MEDIA)) {
    if (match.index < cursor) continue;
    outside += css.slice(cursor, match.index);
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
    }
    darkBodies.push(css.slice(start, i - 1));
    cursor = i;
  }
  outside += css.slice(cursor);
  return { outside, darkBodies };
}

function rawDeclarations(css: string, selector: string): Map<string, string> {
  const raw = new Map<string, string>();
  for (const body of topLevelBlockBodies(css, selector)) {
    for (const [, name, value] of body.matchAll(DECLARATION)) raw.set(name, value);
  }
  return raw;
}

/** Resolves `var(--x)` chains (up to a few hops) against the same map; unknown names stay as written. */
function resolveAliases(raw: Map<string, string>): Map<string, string> {
  const resolved = new Map<string, string>();
  for (const [name, value] of raw) {
    let current = value;
    for (let hop = 0; hop < MAX_ALIAS_HOPS; hop++) {
      const reference = SINGLE_VAR.exec(current)?.[1];
      if (!reference || !raw.has(reference)) break;
      current = raw.get(reference) as string;
    }
    resolved.set(name, current);
  }
  return resolved;
}

/**
 * Reads the `:root` tokens for each color scheme. Light is `:root` outside every
 * `@media (prefers-color-scheme: dark)` block; dark is light overlaid with the `:root` inside those
 * blocks. Each map resolves `var(--x)` aliases against its own mode, so `--card: var(--surface)`
 * gives the dark surface in dark mode.
 */
export function readThemeTokens(css: string): { light: Map<string, string>; dark: Map<string, string> } {
  const uncommented = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const { outside, darkBodies } = splitDarkMedia(uncommented);
  const lightRaw = rawDeclarations(outside, ":root");
  const darkRaw = new Map(lightRaw);
  for (const body of darkBodies) {
    for (const [name, value] of rawDeclarations(body, ":root")) darkRaw.set(name, value);
  }
  return { light: resolveAliases(lightRaw), dark: resolveAliases(darkRaw) };
}
