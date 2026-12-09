/**
 * The shared look of a text field (input, textarea, native select): surface, a 1 px input border that
 * meets 3:1, the control radius, the focus ring, and an error border when `aria-invalid` is set.
 * The error is never shown by color alone: FieldError adds an icon and text.
 */
export const FIELD_CLASS =
  "w-full min-w-0 rounded-control border border-input bg-surface px-3 text-base text-foreground transition-colors duration-(--duration-fast) placeholder:text-muted-foreground focus-ring aria-invalid:border-destructive disabled:cursor-not-allowed disabled:bg-background disabled:opacity-60 md:text-sm";
