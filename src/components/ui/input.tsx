import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./field-classes";

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn(FIELD_CLASS, "min-h-11", className)} {...props} />;
}
