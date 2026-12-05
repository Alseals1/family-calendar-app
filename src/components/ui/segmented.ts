/**
 * A segmented control (the view and scope switchers): outline segments on surface, the selected one
 * filled with ink. Selection is also exposed as `aria-current` or `aria-pressed`, never by fill alone.
 */
export const SEGMENTED_GROUP_CLASS = "flex rounded-control border border-input bg-surface p-0.5";

export const SEGMENT_CLASS =
  "flex min-h-11 flex-1 items-center justify-center rounded-control px-4 text-sm font-medium transition-colors duration-(--duration-fast) focus-ring";

export const SEGMENT_SELECTED_CLASS = "bg-primary text-primary-foreground";

export const SEGMENT_IDLE_CLASS = "text-muted-foreground hover:bg-accent hover:text-foreground";
