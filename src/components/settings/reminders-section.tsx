import { REMINDER_COPY } from "@/lib/copy";
import type { ReminderSettings } from "@/lib/reminders/schemas";
import { DeviceReminders } from "./device-reminders";
import { ReminderSettingsForm } from "./reminder-settings-form";
import { SettingsSection } from "./settings-section";

type RemindersSectionProps = {
  settings: ReminderSettings;
  /** The server's public push key, or null when reminders are not set up (criterion 4). */
  publicKey: string | null;
};

/** T24 (#79): the adult's own choice (D-40), then whether this device shows reminders. */
export function RemindersSection({ settings, publicKey }: RemindersSectionProps) {
  return (
    <SettingsSection id="reminders" title={REMINDER_COPY.title} description={REMINDER_COPY.intro}>
      {publicKey === null ? (
        <p className="text-sm">{REMINDER_COPY.notSetUp}</p>
      ) : (
        <>
          <ReminderSettingsForm settings={settings} />
          <DeviceReminders publicKey={publicKey} />
        </>
      )}
    </SettingsSection>
  );
}
