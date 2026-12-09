import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// DESIGN.md, Components and states: accent primary (near-black, near-white in dark), outline on
// surface, destructive. One focus ring; hover only where the device hovers (Tailwind's hover:
// variant) and never on a disabled button.
export const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-semibold transition-colors duration-(--duration-fast) ease-out focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:not-disabled:bg-primary-hover",
        outline: "border border-input bg-surface text-foreground hover:not-disabled:bg-accent hover:not-disabled:text-accent-foreground",
        destructive: "bg-destructive text-destructive-foreground hover:not-disabled:bg-destructive/90",
      },
      width: { auto: "", full: "w-full" },
    },
    defaultVariants: { variant: "default", width: "auto" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, width, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, width }), className)} {...props} />;
}
