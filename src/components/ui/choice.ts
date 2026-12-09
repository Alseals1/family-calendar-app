/**
 * Shared classes for native radios and checkboxes (no appearance rebuild: `accent-color` is set to the
 * accent in globals.css, and the input itself carries the focus ring). A choice row is a label around
 * the input. The checked row fills with the hover tint and shows a 2 px accent rule on its left edge,
 * so the selection never relies on color alone; the rule is a pseudo-element, so nothing shifts.
 */
export const CHOICE_INPUT_CLASS = "size-5 shrink-0 cursor-pointer focus-ring";

export const CHOICE_ROW_CLASS =
  "relative flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-border bg-surface p-3 transition-colors duration-(--duration-fast) hover:bg-accent has-[:checked]:bg-accent has-[:checked]:before:absolute has-[:checked]:before:inset-y-2 has-[:checked]:before:left-0 has-[:checked]:before:w-0.5 has-[:checked]:before:bg-primary";
