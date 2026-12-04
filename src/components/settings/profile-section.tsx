import { OwnColorForm } from "@/components/family/own-color-form";
import { SETTINGS_COPY } from "@/lib/copy";
import { ProfileForm } from "./profile-form";
import { SettingsSection } from "./settings-section";

type ProfileSectionProps = { familyId: string; name: string; color: string; avatarUrl: string | null };

/** Name and photo, then the calendar color (the existing own-color form, limited to the palette). */
export function ProfileSection({ familyId, name, color, avatarUrl }: ProfileSectionProps) {
  return (
    <SettingsSection id="profile" title={SETTINGS_COPY.profileTitle}>
      <ProfileForm familyId={familyId} name={name} color={color} avatarUrl={avatarUrl} />
      <div className="border-t border-border pt-4">
        <OwnColorForm currentColor={color} />
      </div>
    </SettingsSection>
  );
}
