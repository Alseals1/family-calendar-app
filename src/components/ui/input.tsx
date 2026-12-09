import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./field-classes";

// A file input keeps the native control (D-14: no rebuilt widgets) but its button is styled like a
// small outline control on sunken, and the row is padded so the text sits in the middle.
const FILE_CLASS =
  "py-1.5 file:mr-3 file:min-h-8 file:cursor-pointer file:rounded-control file:border file:border-input file:bg-background file:px-3 file:text-sm file:font-medium file:text-foreground";

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input type={type} className={cn(FIELD_CLASS, "min-h-11", type === "file" && FILE_CLASS, className)} {...props} />
  );
}
