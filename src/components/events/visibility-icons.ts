import { House, Lock, Users, type LucideIcon } from "lucide-react";
import type { Visibility } from "@/lib/events/schema";

/** The lucide icon beside each visibility label (DESIGN.md, Iconography): Private, Shared, Family. */
export const VISIBILITY_ICONS: Record<Visibility, LucideIcon> = {
  private: Lock,
  shared: Users,
  family: House,
};
