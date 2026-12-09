import { SETTINGS_COPY } from "@/lib/copy";
import { ChangePasswordForm } from "./change-password-form";
import { SettingsSection } from "./settings-section";

/** The signed-in email (read-only) and the change-password form. */
export function AccountSection({ email }: { email: string }) {
  return (
    <SettingsSection id="account" title={SETTINGS_COPY.accountTitle}>
      <dl className="flex flex-col gap-1">
        <dt className="text-sm font-medium">{SETTINGS_COPY.emailLabel}</dt>
        <dd className="break-all text-sm text-muted-foreground">{email}</dd>
      </dl>
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">{SETTINGS_COPY.changePasswordTitle}</h3>
        <ChangePasswordForm />
      </div>
    </SettingsSection>
  );
}
