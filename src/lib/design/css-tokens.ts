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
