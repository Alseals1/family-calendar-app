import { CalendarDays } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { NAV_COPY, SHELL_COPY } from "@/lib/copy";

// Stub: T13 builds the calendar.
export default function CalendarPage() {
  return (
    <>
      <PageHeader title={NAV_COPY.calendar} />
      <EmptyState
        icon={CalendarDays}
        title={SHELL_COPY.comingSoonTitle}
        body={SHELL_COPY.calendarEmptyBody}
      />
    </>
  );
}
