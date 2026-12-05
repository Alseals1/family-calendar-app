import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./field-classes";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(FIELD_CLASS, "min-h-24 py-2", className)} {...props} />;
}
