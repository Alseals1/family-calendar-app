import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CalendarScreen } from "@/components/calendar/calendar-screen";
import { hasFamily } from "@/lib/auth/family";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { DEFAULT_WEEK_STARTS_ON, parseMonthKey } from "@/lib/calendar/month-grid";
import { resolveView, VIEW_COOKIE } from "@/lib/calendar/view";
import { parseDateKeyParam } from "@/lib/calendar/week";
import { listEventsInRange } from "@/lib/events/queries";
import { listAssignableMembers } from "@/lib/events/members";
import { agendaLoadRange, monthLoadRange, weekLoadRange } from "@/lib/events/window";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const params = await searchParams;
  const month = parseMonthKey(params.month);
  const date = parseDateKeyParam(params.date);
  const view = resolveView({ view: params.view, month, cookie: (await cookies()).get(VIEW_COOKIE)?.value });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  if (!(await hasFamily(supabase, user.id))) redirect(ONBOARDING_PATH);

  const members = await listAssignableMembers(supabase);

  const range =
    view === "week"
      ? weekLoadRange(date, DEFAULT_WEEK_STARTS_ON)
      : view === "agenda"
        ? agendaLoadRange(date)
        : monthLoadRange(month);
  const events = await listEventsInRange(supabase, range);

  return (
    <CalendarScreen
      view={view}
      month={month}
      date={date}
      weekStartsOn={DEFAULT_WEEK_STARTS_ON}
      events={events}
      members={members}
      userId={user.id}
    />
  );
}
