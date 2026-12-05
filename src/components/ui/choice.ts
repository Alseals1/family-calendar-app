/**
 * Shared classes for native radios and checkboxes (no appearance rebuild: `accent-color` is set to ink
 * in globals.css, and the input itself carries the focus ring). A choice row is a label around the
 * input. The checked row turns its 2 px rule to ink and fills sunken, so the selection never relies
 * on color alone; the rule width never changes, so nothing shifts.
 */
export const CHOICE_INPUT_CLASS = "size-5 shrink-0 cursor-pointer focus-ring";

export const CHOICE_ROW_CLASS =
  "flex min-h-11 cursor-pointer items-start gap-3 rounded-control border-2 border-border bg-surface p-3 transition-colors duration-(--duration-fast) hover:bg-accent has-[:checked]:border-foreground has-[:checked]:bg-sunken";
