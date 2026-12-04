import { LeaveFamily } from "@/components/family/leave-family";
import { FAMILY_COPY, SETTINGS_COPY } from "@/lib/copy";
import { RenameFamilyForm } from "./rename-family-form";
import { SettingsSection } from "./settings-section";

type FamilySectionProps = {
  familyName: string;
  viewerIsOwner: boolean;
  adultCount: number;
  otherAdultName?: string;
};

/** The owner renames the family; another adult sees the name and who may change it. Everyone can leave. */
export function FamilySection({ familyName, viewerIsOwner, adultCount, otherAdultName }: FamilySectionProps) {
  return (
    <SettingsSection id="family" title={SETTINGS_COPY.familyTitle}>
      {viewerIsOwner ? (
        <RenameFamilyForm familyName={familyName} />
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">{FAMILY_COPY.familyNameLabel}</p>
          <p>{familyName}</p>
          <p className="text-sm text-muted-foreground">{SETTINGS_COPY.renameOwnerOnly}</p>
        </div>
      )}
      <LeaveFamily viewerIsOwner={viewerIsOwner} adultCount={adultCount} otherAdultName={otherAdultName} />
    </SettingsSection>
  );
}
