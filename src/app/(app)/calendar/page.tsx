import { redirect } from "next/navigation";
import { CalendarEvents } from "@/components/events/calendar-events";
import { hasFamily } from "@/lib/auth/family";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { listEventsInRange } from "@/lib/events/queries";
import { listAssignableMembers } from "@/lib/events/members";
import { upcomingWindow } from "@/lib/events/window";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Temporary: T13 replaces the upcoming list with the calendar views and their own date range.
export default async function CalendarPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  if (!(await hasFamily(supabase, user.id))) redirect(ONBOARDING_PATH);

  const members = await listAssignableMembers(supabase);

  const events = await listEventsInRange(supabase, upcomingWindow());

  return <CalendarEvents events={events} members={members} userId={user.id} />;
}
