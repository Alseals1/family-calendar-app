"use client";

import type { ComponentProps } from "react";
import { useWideScreen } from "./use-wide-screen";
import { WeekGrid } from "./week-grid";
import { WeekList } from "./week-list";

type WeekViewProps = ComponentProps<typeof WeekGrid>;

/** The week view (CAL-1): a 7-column time grid on wide screens, seven day sections on a phone. */
export function WeekView(props: WeekViewProps) {
  const wide = useWideScreen();
  return wide ? <WeekGrid {...props} /> : <WeekList {...props} />;
}
