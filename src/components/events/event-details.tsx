import type { ReactNode } from "react";
import { CalendarArrowDown, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EVENT_COPY, FEED_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { formatEventWhen } from "@/lib/events/format";
import { repeatSummary } from "@/lib/events/recurrence";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { ImportedAssignForm } from "./imported-assign-form";
import { VISIBILITY_ICONS } from "./visibility-icons";

type EventDetailsProps = {
  event: CalendarEvent;
  members: AssignableMember[];
  timeZone: string;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

/**
 * Everything about one event. Edit and Delete show only to someone who may use them (EVT-8). A
 * repeating event names its rule; a cancelled occurrence says so, is struck through, and has no Edit
 * (T21: a cancelled occurrence is not restored). An imported event (T23) names its source and has no
 * Edit or Delete; the assign form takes their place, as setting who it is for is the one change allowed.
 */
export function EventDetails({ event, members, timeZone, canEdit, onEdit, onDelete }: EventDetailsProps) {
  const assigned = members.filter((member) => event.assignedMemberIds.includes(member.id));
  const summary = repeatSummary(event);
  const VisibilityIcon = VISIBILITY_ICONS[event.visibility];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        {event.isCancelled ? (
          <p className="text-sm font-semibold text-muted-foreground">{REPEAT_COPY.cancelled}</p>
        ) : null}
        <h3 className={cn("break-words text-xl font-bold", event.isCancelled && "text-muted-foreground line-through")}>
          {event.title}
        </h3>
      </div>
      <p className="mono-figures">{formatEventWhen(event, timeZone)}</p>
      {summary ? (
        <p className="flex items-center gap-2">
          <Repeat aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          {summary}
        </p>
      ) : null}
      {event.location ? <Detail label={EVENT_COPY.locationLabel}>{event.location}</Detail> : null}
      {event.description ? (
        <Detail label={EVENT_COPY.descriptionLabel}>
          <span className="whitespace-pre-wrap break-words">{event.description}</span>
        </Detail>
      ) : null}
      {event.feedId ? (
        <ImportedAssignForm key={event.key} eventId={event.id} members={members} value={event.assignedMemberIds} />
      ) : (
        <Detail label={EVENT_COPY.membersLabel}>
          {assigned.length === 0 ? (
            <span className="text-muted-foreground">{EVENT_COPY.noMembers}</span>
          ) : (
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {assigned.map((member) => (
                <li key={member.id} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-3 shrink-0 rounded-full"
                    style={{ backgroundColor: member.calendar_color }}
                  />
                  {member.member_name}
                </li>
              ))}
            </ul>
          )}
        </Detail>
      )}
      <Detail label={EVENT_COPY.visibilityLabel}>
        <span className="flex items-center gap-2">
          <VisibilityIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span>{VISIBILITY_LABELS[event.visibility]}</span>
        </span>
      </Detail>
      {event.feedId && event.feedName ? (
        <Detail label={FEED_COPY.sourceLabel}>
          <span className="flex items-center gap-2 text-sm">
            <CalendarArrowDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span>{FEED_COPY.importedFrom(event.feedName)}</span>
          </span>
        </Detail>
      ) : null}
      {canEdit ? (
        <div className="flex flex-wrap justify-end gap-2">
          {event.isCancelled ? null : (
            <Button variant="outline" onClick={onEdit}>
              {EVENT_COPY.edit}
            </Button>
          )}
          <Button variant="destructive" onClick={onDelete}>
            {EVENT_COPY.delete}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div>{children}</div>
    </div>
  );
}
