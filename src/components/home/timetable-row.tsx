import { House, Lock, Repeat, Users, type LucideIcon } from "lucide-react";
import { HOME_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { eventColor } from "@/lib/events/color";
import { eventLabelParts, formatDayTime } from "@/lib/events/format";
import { eventMemberBadge } from "@/lib/events/member-badge";
import type { AssignableMember } from "@/lib/events/members";
import { isOwnPrivateMark } from "@/lib/events/privacy-mark";
import type { CalendarEvent, Visibility } from "@/lib/events/schema";
import { timeColumn } from "@/lib/events/time-column";
import { cn } from "@/lib/utils";

export type RowEmphasis = "none" | "selected" | "muted";

const VISIBILITY_ICONS: Record<Visibility, LucideIcon> = { private: Lock, shared: Users, family: House };

type TimetableRowProps = {
  event: CalendarEvent;
  /** The day this row is drawn under: the time column depends on it for an event over several days. */
  day: DateKey;
  timeZone: string;
  members: AssignableMember[];
  /** While a person is selected in the Pulse bar: their rows are "selected", all others "muted". */
  emphasis: RowEmphasis;
  onOpen: (eventKey: string) => void;
};

/**
 * One event on Home (DESIGN.md, Event row): a 72 px right-aligned mono time column beside a card with
 * a bar in the member color, the title, a name badge (dot and name) and the visibility line (icon and
 * the exact PRD §4 label). The card is the button, so its name carries every visible string, and the
 * time column, which only repeats the time, is hidden from assistive technology.
 *
 * Emphasis never lowers opacity: a selected row gets a 6 px bar, the others muted ink on the page color.
 * The viewer's own private event keeps the hatch either way (D-28, `isOwnPrivateMark`).
 */
export function TimetableRow({ event, day, timeZone, members, emphasis, onOpen }: TimetableRowProps) {
  const isPrivate = isOwnPrivateMark(event);
  const time = timeColumn(event, day, timeZone);
  const badge = eventMemberBadge(event, members);
  const VisibilityIcon = VISIBILITY_ICONS[event.visibility];
  const label = HOME_COPY.rowLabel({
    title: event.title,
    cancelled: event.isCancelled,
    badge: badge.name,
    visibility: VISIBILITY_LABELS[event.visibility],
    when: formatDayTime(event, timeZone),
    repeats: eventLabelParts(event).repeats,
  });

  return (
    <div className="flex items-start gap-3">
      <p aria-hidden="true" className="flex min-h-11 w-18 shrink-0 flex-col items-end justify-center text-xs font-bold mono-figures">
        <span>{time.start}</span>
        {time.duration ? <span className="font-normal text-muted-foreground">{time.duration}</span> : null}
      </p>
      <button
        type="button"
        aria-label={label}
        onClick={() => onOpen(event.key)}
        data-emphasis={emphasis}
        data-visibility={isPrivate ? "private" : undefined}
        style={{ borderLeftColor: eventColor(event, members) }}
        className={cn(
          "flex min-h-11 min-w-0 flex-1 flex-col gap-1 rounded-control border border-border border-l-4 px-3 py-2 text-left transition-colors duration-(--duration-fast) focus-ring",
          emphasis === "muted" ? "bg-background text-muted-foreground hover:bg-accent" : "bg-surface hover:bg-accent",
          // The 6 px bar takes 2 px more than the 4 px one, so the text keeps its place.
          emphasis === "selected" && "border-l-6 pl-2.5",
          isPrivate && "bg-hatch",
        )}
      >
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="min-w-0 grow break-words text-base font-bold">
            {event.isCancelled ? (
              <>
                <span className="text-sm font-semibold text-muted-foreground">{REPEAT_COPY.cancelled}</span>{" "}
                <span className="text-muted-foreground line-through">{event.title}</span>
              </>
            ) : (
              event.title
            )}
            {event.repeat ? (
              <Repeat aria-hidden="true" className="ml-1.5 inline size-4 align-text-bottom text-muted-foreground" />
            ) : null}
          </span>
          {/* Spaces between the card's texts keep them apart in its text, which a "label in name" check
              (WCAG 2.5.3) compares with the name; layout draws none of them. */}{" "}
          <span className="inline-flex max-w-full items-center gap-1.5 text-sm">
            <span aria-hidden="true" style={{ backgroundColor: badge.color }} className="size-2.5 shrink-0 rounded-full" />
            <span className="truncate">{badge.name}</span>
          </span>
        </span>{" "}
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <VisibilityIcon aria-hidden="true" className="size-4 shrink-0" />
          {VISIBILITY_LABELS[event.visibility]}
        </span>
      </button>
    </div>
  );
}
