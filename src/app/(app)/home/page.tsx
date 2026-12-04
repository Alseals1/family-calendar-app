import { redirect } from "next/navigation";
import { HomeScreen } from "@/components/home/home-screen";
import { MembersRow } from "@/components/home/members-row";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { listAssignableMembers } from "@/lib/events/members";
import { listEventsInRange } from "@/lib/events/queries";
import { homeLoadRange } from "@/lib/events/window";
import { getMyFamily } from "@/lib/family/queries";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  const [family, members, events] = await Promise.all([
    getMyFamily(supabase, user.id),
    listAssignableMembers(supabase),
    listEventsInRange(supabase, homeLoadRange()),
  ]);
  if (!family) redirect(ONBOARDING_PATH);

  return (
    <HomeScreen
      events={events}
      members={members}
      userId={user.id}
      membersRow={<MembersRow adults={family.members} kids={family.children} />}
    />
  );
}
