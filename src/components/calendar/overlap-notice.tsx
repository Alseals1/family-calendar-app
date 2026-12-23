"use client";

import { ChevronDown, ChevronUp, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { previewOverlap, type Overlap } from "@/lib/calendar/overlaps";
import { OVERLAP_COPY } from "@/lib/copy";
import { formatOverlapWhen } from "@/lib/events/format";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { useOverlapDismissals } from "./overlap-dismissals";

type OverlapNoticeProps = {
  overlaps: Overlap[];
  members: AssignableMember[];
  timeZone: string;
  onOpenEvent: (eventKey: string) => void;
};

// A title may be a pasted link with nowhere to break, so the text is allowed to wrap anywhere it must:
// the span can shrink (min-w-0) and break the word, or it would widen the whole page.
const TITLE_BUTTON_CLASS =
  "inline-flex min-h-11 min-w-11 items-center justify-start rounded-control text-left font-semibold underline-offset-4 hover:underline focus-ring";

function TitleButton({ event, onOpen }: { event: CalendarEvent; onOpen: (eventKey: string) => void }) {
  return (
    <button type="button" className={TITLE_BUTTON_CLASS} onClick={() => onOpen(event.key)}>
      <span className="min-w-0 break-words">{event.title}</span>
    </button>
  );
}

/** What a dismissal names: the pair and when they clash, so a moved event warns again. */
const dismissalKey = (overlap: Overlap) => `${overlap.key}|${overlap.start}|${overlap.end}`;

function OverlapRow({
  overlap,
  members,
  timeZone,
  onOpenEvent,
  onDismiss,
}: {
  overlap: Overlap;
  members: AssignableMember[];
  timeZone: string;
  onOpenEvent: (eventKey: string) => void;
  onDismiss: () => void;
}) {
  const people = overlap.memberIds.flatMap((id) => members.find((m) => m.id === id) ?? []);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
      <div className="flex min-w-0 flex-col">
        <p className="flex flex-wrap items-center gap-x-1.5 text-base">
          <TitleButton event={overlap.first} onOpen={onOpenEvent} />
          <span>{OVERLAP_COPY.and}</span>
          <TitleButton event={overlap.second} onOpen={onOpenEvent} />
          <span>{OVERLAP_COPY.overlap}</span>
        </p>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <span className="mono-figures">{formatOverlapWhen(overlap.start, overlap.end, timeZone)}</span>
          <span className="inline-flex flex-wrap items-center gap-x-1.5">
            {people.map((member) => (
              <span
                key={member.id}
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: member.calendar_color }}
              />
            ))}
            <span>{OVERLAP_COPY.people(people.map((member) => member.member_name))}</span>
          </span>
        </p>
      </div>
      <Button
        variant="outline"
        aria-label={OVERLAP_COPY.dismissLabel(overlap.first.title, overlap.second.title)}
        onClick={onDismiss}
      >
        {OVERLAP_COPY.dismiss}
      </Button>
    </li>
  );
}

/**
 * The overlap warning (T22, D-25, DESIGN.md "Overlap notice"): a list of the pairs of events the
 * viewer can see that overlap in time and share a person. Each title opens that event; Dismiss hides
 * one pair's clash until the page reloads, on Home and Calendar alike (`OverlapDismissalsProvider`).
 * It only formats what `findOverlaps` found in the rows the view already draws. With nothing to show it
 * renders nothing. With two or more it starts collapsed to the count and one row (`previewOverlap`),
 * so repeating clashes do not push the schedule off the screen (#136); the open state lasts only while
 * the notice stays mounted.
 */
export function OverlapNotice({ overlaps, members, timeZone, onOpenEvent }: OverlapNoticeProps) {
  const { dismissed, dismiss } = useOverlapDismissals();
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const shown = overlaps.filter((overlap) => !dismissed.has(dismissalKey(overlap)));
  if (shown.length === 0) return null;

  const canCollapse = shown.length > 1;
  // The notice only renders in the browser (the time zone is known), so the clock is the viewer's.
  const preview = previewOverlap(shown, new Date());
  const listed = canCollapse && !expanded ? shown.filter((overlap) => overlap === preview) : shown;
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <section aria-label={OVERLAP_COPY.regionLabel} className="rounded-control border border-border bg-surface">
      <div className="flex flex-wrap items-center gap-x-2 border-b border-border px-3">
        <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-warning" />
        <h2 className="py-2 text-sm font-bold text-foreground">{OVERLAP_COPY.heading(shown.length)}</h2>
        {canCollapse ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-label={expanded ? OVERLAP_COPY.showFewerLabel : OVERLAP_COPY.showAllLabel(shown.length)}
            className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-control text-sm font-semibold text-foreground underline-offset-4 hover:underline focus-ring"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? OVERLAP_COPY.showFewer : OVERLAP_COPY.showAll}
            <Chevron aria-hidden="true" className="size-4 shrink-0" />
          </button>
        ) : null}
      </div>
      <ul id={listId} className="divide-y divide-border">
        {listed.map((overlap) => (
          <OverlapRow
            key={overlap.key}
            overlap={overlap}
            members={members}
            timeZone={timeZone}
            onOpenEvent={onOpenEvent}
            onDismiss={() => dismiss(dismissalKey(overlap))}
          />
        ))}
      </ul>
    </section>
  );
}
