import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EVENT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { formatEventWhen } from "@/lib/events/format";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";

type EventDetailsProps = {
  event: CalendarEvent;
  members: AssignableMember[];
  timeZone: string;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

/** Everything about one event. Edit and Delete show only to someone who may use them (EVT-8). */
export function EventDetails({ event, members, timeZone, canEdit, onEdit, onDelete }: EventDetailsProps) {
  const assigned = members.filter((member) => event.assignedMemberIds.includes(member.id));
  return (
    <div className="flex flex-col gap-4">
      <h3 className="break-words font-display text-xl font-semibold">{event.title}</h3>
      <p>{formatEventWhen(event, timeZone)}</p>
      {event.location ? <Detail label={EVENT_COPY.locationLabel}>{event.location}</Detail> : null}
      {event.description ? (
        <Detail label={EVENT_COPY.descriptionLabel}>
          <span className="whitespace-pre-wrap break-words">{event.description}</span>
        </Detail>
      ) : null}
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
      <Detail label={EVENT_COPY.visibilityLabel}>{VISIBILITY_LABELS[event.visibility]}</Detail>
      {canEdit ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onEdit}>
            {EVENT_COPY.edit}
          </Button>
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
