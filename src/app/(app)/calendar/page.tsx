import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CalendarScreen } from "@/components/calendar/calendar-screen";
import { hasFamily } from "@/lib/auth/family";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { parseMonthKey } from "@/lib/calendar/month-grid";
import { resolveView, VIEW_COOKIE } from "@/lib/calendar/view";
import { parseDateKeyParam } from "@/lib/calendar/week";
import { listEventsInRange } from "@/lib/events/queries";
import { listAssignableMembers } from "@/lib/events/members";
import { getMyPreferences } from "@/lib/settings/queries";
import { agendaLoadRange, monthLoadRange, weekLoadRange } from "@/lib/events/window";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const params = await searchParams;
  const month = parseMonthKey(params.month);
  const date = parseDateKeyParam(params.date);
  const cookie = (await cookies()).get(VIEW_COOKIE)?.value;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  if (!(await hasFamily(supabase, user.id))) redirect(ONBOARDING_PATH);

  const [members, { weekStartsOn, defaultView }] = await Promise.all([
    listAssignableMembers(supabase),
    getMyPreferences(supabase),
  ]);
  // D-16: ?view=, else the remembered last view, else the default view from Settings, else Month.
  const view = resolveView({ view: params.view, month, cookie, defaultView });

  const range =
    view === "week"
      ? weekLoadRange(date, weekStartsOn)
      : view === "agenda"
        ? agendaLoadRange(date)
        : monthLoadRange(month);
  const events = await listEventsInRange(supabase, range);

  return (
    <CalendarScreen
      view={view}
      month={month}
      date={date}
      weekStartsOn={weekStartsOn}
      events={events}
      members={members}
      userId={user.id}
    />
  );
}
