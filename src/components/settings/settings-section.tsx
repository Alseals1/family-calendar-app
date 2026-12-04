import type { ReactNode } from "react";

type SettingsSectionProps = {
  /** Used to name the section by its heading; unique on the page. */
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
};

/** One titled block of the Settings screen: a heading, an optional line of help, and its controls. */
export function SettingsSection({ id, title, description, children }: SettingsSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
