import type { ReactNode } from "react";
import type { DateKey } from "@/lib/dates/all-day";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { NowLine } from "./now-line";
import { TimetableRow, type RowEmphasis } from "./timetable-row";

type TimetableListProps = {
  events: CalendarEvent[];
  day: DateKey;
  timeZone: string;
  members: AssignableMember[];
  emphasisOf: (event: CalendarEvent) => RowEmphasis;
  onOpenEvent: (eventKey: string) => void;
  /** Draws the now line before the row at `index` (after the last row when `index` is the length). */
  nowLine?: { time: string; index: number };
  /** List items drawn after the rows and the now line. */
  children?: ReactNode;
};

/** A day's events as timetable rows, 8 px apart (DESIGN.md, Spacing), with the now line among them for today. */
export function TimetableList({ events, day, timeZone, members, emphasisOf, onOpenEvent, nowLine, children }: TimetableListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {events.map((event, index) => (
        <ListItems key={event.key} nowLine={nowLine?.index === index ? nowLine : undefined}>
          <li>
            <TimetableRow
              event={event}
              day={day}
              timeZone={timeZone}
              members={members}
              emphasis={emphasisOf(event)}
              onOpen={onOpenEvent}
            />
          </li>
        </ListItems>
      ))}
      {nowLine && nowLine.index >= events.length ? <NowLine time={nowLine.time} /> : null}
      {children}
    </ul>
  );
}

function ListItems({ nowLine, children }: { nowLine?: { time: string }; children: ReactNode }) {
  return (
    <>
      {nowLine ? <NowLine time={nowLine.time} /> : null}
      {children}
    </>
  );
}
