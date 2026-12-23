import { RULED_LIST_CLASS } from "@/components/layout/section";
import { DISPLAY_COPY } from "@/lib/copy";
import { MAX_DISPLAY_LINKS } from "@/lib/display/limits";
import type { DisplayLink } from "@/lib/display/queries";
import { CreateDisplayLinkForm } from "./create-display-link-form";
import { DisplayLinkRow } from "./display-link-row";
import { SettingsSection } from "./settings-section";

type WallDisplaySectionProps = {
  links: DisplayLink[];
  /** The names of the family's adults, by user id. */
  creatorNames: Record<string, string>;
};

/** Any adult of the family creates, lists and revokes the links a wall display opens (T34, D-35). */
export function WallDisplaySection({ links, creatorNames }: WallDisplaySectionProps) {
  return (
    <SettingsSection id="wall-display" title={DISPLAY_COPY.title} description={DISPLAY_COPY.intro}>
      {links.length > 0 ? (
        <ul className={RULED_LIST_CLASS}>
          {links.map((link) => (
            <DisplayLinkRow
              key={link.id}
              link={link}
              creatorName={(link.createdBy && creatorNames[link.createdBy]) || DISPLAY_COPY.formerMember}
            />
          ))}
        </ul>
      ) : null}
      <CreateDisplayLinkForm atLimit={links.length >= MAX_DISPLAY_LINKS} />
    </SettingsSection>
  );
}
