import { Settings } from "lucide-react";
import { LogoutButton } from "@/components/auth/logout-button";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { NAV_COPY, SHELL_COPY } from "@/lib/copy";

// Stub: T17 builds Settings.
export default function SettingsPage() {
  return (
    <>
      <PageHeader title={NAV_COPY.settings} />
      <EmptyState
        icon={Settings}
        title={SHELL_COPY.comingSoonTitle}
        body={SHELL_COPY.settingsEmptyBody}
      />
      <div>
        <LogoutButton />
      </div>
    </>
  );
}
