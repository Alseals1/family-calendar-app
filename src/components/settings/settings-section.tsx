import type { ReactNode } from "react";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";

type SettingsSectionProps = {
  /** Used to name the section by its heading; unique on the page. */
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
};

/** One titled block of the Settings screen: a ruled Fraunces heading, an optional line of help, and its controls. */
export function SettingsSection({ id, title, description, children }: SettingsSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className={SECTION_HEADING_CLASS}>
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
