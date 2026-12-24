"use client";

import { TriangleAlert } from "lucide-react";
import { useRef, type KeyboardEvent, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { Overlap } from "@/lib/calendar/overlaps";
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
  /** The screen's schedule heading, which takes focus when the last warning is dismissed. */
  headingRef: RefObject<HTMLElement | null>;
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

// Focus moves to another Dismiss button, so a held Enter would run down the list. Only the first
// press counts. A held Tab still moves through the page.
function ignoreHeldEnter(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.key === "Enter" && event.repeat) event.preventDefault();
}

/**
 * The overlap warning (T22, D-25, DESIGN.md "Overlap notice"): a list of the pairs of events the
 * viewer can see that overlap in time and share a person. Each title opens that event; Dismiss hides
 * one pair's clash until the page reloads, on Home and Calendar alike (`OverlapDismissalsProvider`).
 * It only formats what `findOverlaps` found in the rows the view already draws. With nothing to show it
 * renders nothing.
 *
 * Dismiss never drops focus to the page: it moves to the next row's Dismiss button, else the previous
 * row's, else the schedule heading.
 */
export function OverlapNotice({ overlaps, members, timeZone, onOpenEvent, headingRef }: OverlapNoticeProps) {
  const { dismissed, dismiss } = useOverlapDismissals();
  const dismissButtons = useRef(new Map<string, HTMLButtonElement>());
  const shown = overlaps.filter((overlap) => !dismissed.has(dismissalKey(overlap)));
  if (shown.length === 0) return null;

  return (
    <section aria-label={OVERLAP_COPY.regionLabel} className="rounded-control border border-border bg-surface">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-warning" />
        <h2 className="text-sm font-bold text-foreground">{OVERLAP_COPY.heading(shown.length)}</h2>
      </div>
      <ul className="divide-y divide-border">
        {shown.map((overlap, index) => {
          const when = formatOverlapWhen(overlap.start, overlap.end, timeZone);
          const people = overlap.memberIds.flatMap((id) => members.find((m) => m.id === id) ?? []);
          return (
            <li key={overlap.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
              <div className="flex min-w-0 flex-col">
                <p className="flex flex-wrap items-center gap-x-1.5 text-base">
                  <TitleButton event={overlap.first} onOpen={onOpenEvent} />
                  <span>{OVERLAP_COPY.and}</span>
                  <TitleButton event={overlap.second} onOpen={onOpenEvent} />
                  <span>{OVERLAP_COPY.overlap}</span>
                </p>
                <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                  <span className="mono-figures">{when}</span>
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
                ref={(button) => {
                  if (!button) return;
                  dismissButtons.current.set(overlap.key, button);
                  return () => {
                    dismissButtons.current.delete(overlap.key);
                  };
                }}
                variant="outline"
                aria-label={OVERLAP_COPY.dismissLabel(overlap.first.title, overlap.second.title, when)}
                onKeyDown={ignoreHeldEnter}
                onClick={() => {
                  // Focus moves before the row goes, so it never passes through the page body.
                  const neighbour = shown[index + 1] ?? shown[index - 1];
                  const target = neighbour ? dismissButtons.current.get(neighbour.key) : headingRef.current;
                  target?.focus();
                  dismiss(dismissalKey(overlap));
                }}
              >
                {OVERLAP_COPY.dismiss}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
