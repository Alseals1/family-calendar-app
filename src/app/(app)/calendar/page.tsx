import { redirect } from "next/navigation";
import { CalendarScreen } from "@/components/calendar/calendar-screen";
import { hasFamily } from "@/lib/auth/family";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { DEFAULT_WEEK_STARTS_ON, parseMonthKey } from "@/lib/calendar/month-grid";
import { listEventsInRange } from "@/lib/events/queries";
import { listAssignableMembers } from "@/lib/events/members";
import { monthLoadRange } from "@/lib/events/window";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const month = parseMonthKey((await searchParams).month);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  if (!(await hasFamily(supabase, user.id))) redirect(ONBOARDING_PATH);

  const members = await listAssignableMembers(supabase);

  const events = await listEventsInRange(supabase, monthLoadRange(month));

  return (
    <CalendarScreen
      month={month}
      weekStartsOn={DEFAULT_WEEK_STARTS_ON}
      events={events}
      members={members}
      userId={user.id}
    />
  );
}
