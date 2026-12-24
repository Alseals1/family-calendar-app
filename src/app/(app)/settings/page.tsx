import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { PageHeader } from "@/components/layout/page-header";
import { AccountSection } from "@/components/settings/account-section";
import { CalendarSubscriptionsSection } from "@/components/settings/calendar-subscriptions-section";
import { FamilySection } from "@/components/settings/family-section";
import { PreferencesForm } from "@/components/settings/preferences-form";
import { ProfileSection } from "@/components/settings/profile-section";
import { RemindersSection } from "@/components/settings/reminders-section";
import { SettingsSection } from "@/components/settings/settings-section";
import { WallDisplaySection } from "@/components/settings/wall-display-section";
import { hasFamily } from "@/lib/auth/family";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { NAV_COPY, SETTINGS_COPY } from "@/lib/copy";
import { listDisplayLinks } from "@/lib/display/queries";
import { listAssignableMembers } from "@/lib/events/members";
import { getMyFamily } from "@/lib/family/queries";
import { listFamilyFeeds } from "@/lib/feeds/queries";
import { testOriginFromEnv } from "@/lib/feeds/test-origin";
import { pushKeysFromEnv } from "@/lib/reminders/push-keys";
import { getMyReminderSettings } from "@/lib/reminders/queries";
import { getMyPreferences } from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Account, profile, calendar preferences, reminders (T24), calendar subscriptions (T23), family, wall
// display (T34) and log out (T17, UI-5).
export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);
  if (!(await hasFamily(supabase, user.id))) redirect(ONBOARDING_PATH);

  const family = await getMyFamily(supabase, user.id);
  if (!family) redirect(ONBOARDING_PATH);
  const me = family.members.find((member) => member.isMe);
  if (!me) redirect(ONBOARDING_PATH);
  const [preferences, reminders, feeds, displayLinks, members] = await Promise.all([
    getMyPreferences(supabase),
    getMyReminderSettings(supabase),
    listFamilyFeeds(supabase),
    listDisplayLinks(supabase),
    listAssignableMembers(supabase),
  ]);
  const adultNames = Object.fromEntries(members.flatMap((m) => (m.user_id ? [[m.user_id, m.member_name]] : [])));

  return (
    <div className="flex max-w-2xl flex-col gap-8 md:gap-10">
      <PageHeader title={NAV_COPY.settings} />
      <AccountSection email={user.email ?? ""} />
      <ProfileSection familyId={family.id} name={me.name} color={me.color} avatarUrl={me.avatarUrl} />
      <SettingsSection id="preferences" title={SETTINGS_COPY.preferencesTitle}>
        <PreferencesForm weekStartsOn={preferences.weekStartsOn} defaultView={preferences.defaultView} />
      </SettingsSection>
      <RemindersSection settings={reminders} publicKey={pushKeysFromEnv()?.publicKey ?? null} />
      <CalendarSubscriptionsSection feeds={feeds} userId={user.id} testOrigin={testOriginFromEnv()} />
      <FamilySection
        familyName={family.name}
        viewerIsOwner={family.viewerIsOwner}
        adultCount={family.members.length}
        otherAdultName={family.members.find((member) => !member.isMe)?.name}
      />
      <WallDisplaySection links={displayLinks} creatorNames={adultNames} />
      <div>
        <LogoutButton />
      </div>
    </div>
  );
}
