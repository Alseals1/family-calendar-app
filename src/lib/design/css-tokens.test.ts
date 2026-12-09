import { describe, expect, it } from "vitest";
import { readCustomProperties, readThemeTokens } from "./css-tokens";

const CSS = `
@import "tailwindcss";

@theme inline {
  --color-background: var(--background);
  /* --color-ghost: red; */
  --font-display: var(--font-fraunces);
}

@theme {
  --radius-*: initial;
  --radius-control: 0.375rem;
}

:root {
  /* paper */
  --background: oklch(0.985 0.004 85);
  --foreground: oklch(0.23 0.02 55);
  --ring: var(--foreground);
  --missing: var(--not-defined);
}

.other {
  --background: oklch(0 0 0);
}
`;

describe("readCustomProperties", () => {
  it("reads the custom properties of :root as a name to value map", () => {
    const root = readCustomProperties(CSS, ":root");
    expect(root.get("--background")).toBe("oklch(0.985 0.004 85)");
    expect(root.get("--foreground")).toBe("oklch(0.23 0.02 55)");
  });

  it("reads only the named block", () => {
    const root = readCustomProperties(CSS, ":root");
    expect(root.get("--background")).not.toBe("oklch(0 0 0)");
    expect(root.has("--color-background")).toBe(false);
  });

  it("reads @theme inline, and @theme without picking up @theme inline", () => {
    const inline = readCustomProperties(CSS, "@theme inline");
    expect(inline.get("--color-background")).toBe("var(--background)");
    expect(inline.has("--radius-control")).toBe(false);

    const theme = readCustomProperties(CSS, "@theme");
    expect(theme.get("--radius-control")).toBe("0.375rem");
    expect(theme.get("--radius-*")).toBe("initial");
    expect(theme.has("--color-background")).toBe(false);
  });

  it("skips commented-out declarations", () => {
    expect(readCustomProperties(CSS, "@theme inline").has("--color-ghost")).toBe(false);
  });

  it("resolves var(--x) one level against the same block", () => {
    const root = readCustomProperties(CSS, ":root");
    expect(root.get("--ring")).toBe("oklch(0.23 0.02 55)");
  });

  it("leaves var(--x) as written when the block does not define --x", () => {
    expect(readCustomProperties(CSS, ":root").get("--missing")).toBe("var(--not-defined)");
  });

  it("returns an empty map when the block is absent", () => {
    expect(readCustomProperties(CSS, ".dark").size).toBe(0);
  });
});

const THEMED = `
@theme inline {
  --color-background: var(--background);
}

:root {
  --a: oklch(1 0 0);
  --surface: oklch(0.9 0 0);
  --card: var(--surface);
  --sidebar-accent: var(--card);
  --only-light: 1px;
}

@media (prefers-color-scheme: dark) {
  :root {
    /* dark */
    --a: oklch(0.2 0 0);
    --surface: oklch(0.3 0 0);
  }
}
`;

describe("readThemeTokens", () => {
  it("keeps the light value when a nested dark :root sets the same token", () => {
    const { light, dark } = readThemeTokens(THEMED);
    expect(light.get("--a")).toBe("oklch(1 0 0)");
    expect(dark.get("--a")).toBe("oklch(0.2 0 0)");
  });

  it("resolves an alias against its own mode", () => {
    const { light, dark } = readThemeTokens(THEMED);
    expect(light.get("--card")).toBe("oklch(0.9 0 0)");
    expect(dark.get("--card")).toBe("oklch(0.3 0 0)");
  });

  it("resolves a two-hop alias", () => {
    const { light, dark } = readThemeTokens(THEMED);
    expect(light.get("--sidebar-accent")).toBe("oklch(0.9 0 0)");
    expect(dark.get("--sidebar-accent")).toBe("oklch(0.3 0 0)");
  });

  it("carries light-only tokens into dark", () => {
    expect(readThemeTokens(THEMED).dark.get("--only-light")).toBe("1px");
  });

  it("gives dark the light values when there is no dark block", () => {
    const { light, dark } = readThemeTokens(CSS);
    expect(dark).toEqual(light);
    expect(light.get("--ring")).toBe("oklch(0.23 0.02 55)");
  });
});
