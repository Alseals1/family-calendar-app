import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EVENT_COPY, FEED_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import { canEditEvent } from "@/lib/events/permissions";
import { EventDetails } from "./event-details";

const members: AssignableMember[] = [
  { id: "m-me", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#16a34a" },
];

const base = makeEvent({
  id: "e1",
  title: "Soccer Practice",
  description: "Bring water",
  location: "North Field",
  start_time: "2026-12-03T14:00:00.000Z",
  end_time: "2026-12-03T15:00:00.000Z",
  visibility: "family",
  calendar_type: "family",
  assignedMemberIds: ["m-mia"],
});

function show(event = base, canEdit = true, handlers = { onEdit: () => {}, onDelete: () => {} }) {
  render(<EventDetails event={event} members={members} timeZone="UTC" canEdit={canEdit} {...handlers} />);
}

describe("EventDetails", () => {
  it("shows the title, when, location, description, members and visibility", () => {
    show();
    expect(screen.getByText("Soccer Practice")).toBeInTheDocument();
    expect(screen.getByText("Thu, Dec 3, 2026 · 2:00 PM – 3:00 PM")).toBeInTheDocument();
    expect(screen.getByText("North Field")).toBeInTheDocument();
    expect(screen.getByText("Bring water")).toBeInTheDocument();
    expect(screen.getByText("Mia")).toBeInTheDocument();
    expect(screen.queryByText("Pat")).not.toBeInTheDocument();
    expect(screen.getByText(VISIBILITY_LABELS.family)).toBeInTheDocument();
  });

  it("says All day for an all-day event", () => {
    show(
      makeEvent({
        id: "e2",
        is_all_day: true,
        start_time: "2026-12-03T00:00:00.000Z",
        end_time: "2026-12-04T00:00:00.000Z",
      }),
    );
    expect(screen.getByText("Thu, Dec 3, 2026 · All day")).toBeInTheDocument();
  });

  it("says no one is assigned, and leaves out an empty location and description", () => {
    show(makeEvent({ id: "e3", assignedMemberIds: [] }));
    expect(screen.getByText(EVENT_COPY.noMembers)).toBeInTheDocument();
    expect(screen.queryByText(EVENT_COPY.locationLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(EVENT_COPY.descriptionLabel)).not.toBeInTheDocument();
  });

  it("skips member ids that are not in the family list", () => {
    show(makeEvent({ id: "e4", assignedMemberIds: ["someone-else"] }));
    expect(screen.getByText(EVENT_COPY.noMembers)).toBeInTheDocument();
  });

  it("calls the Edit and Delete handlers", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    show(base, true, { onEdit, onDelete });
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.edit }));
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.delete }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("hides Edit and Delete for another adult's shared event", () => {
    const shared = makeEvent({ id: "e5", created_by: ME, visibility: "shared" });
    show(shared, canEditEvent(shared, SPOUSE));
    expect(screen.queryByRole("button", { name: EVENT_COPY.edit })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: EVENT_COPY.delete })).not.toBeInTheDocument();
  });

  it("shows Edit and Delete for a family event another adult created", () => {
    show(base, canEditEvent(makeEvent({ id: "e6", created_by: ME, visibility: "family" }), SPOUSE));
    expect(screen.getByRole("button", { name: EVENT_COPY.edit })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: EVENT_COPY.delete })).toBeInTheDocument();
  });
});

describe("EventDetails for a series (T21)", () => {
  const occurrence = {
    ...base,
    key: "e1:2026-12-01",
    seriesId: "e1",
    occurrenceDate: "2026-12-01",
    repeat: { rule: "weekly" as const, until: "2027-06-29", timeZone: "UTC" },
  };

  it("shows the repeat summary with the repeat marker", () => {
    const { container } = render(
      <EventDetails event={occurrence} members={members} timeZone="UTC" canEdit onEdit={() => {}} onDelete={() => {}} />,
    );
    expect(screen.getByText("Repeats weekly on Tuesday until June 29, 2027")).toBeInTheDocument();
    expect(container.querySelector("svg.lucide-repeat")).toHaveAttribute("aria-hidden", "true");
  });

  it("labels a cancelled occurrence, strikes its title, and offers Delete but no Edit", () => {
    show({ ...occurrence, isCancelled: true });
    expect(screen.getByText(REPEAT_COPY.cancelled)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Soccer Practice" })).toHaveClass("line-through");
    expect(screen.queryByRole("button", { name: EVENT_COPY.edit })).toBeNull();
    expect(screen.getByRole("button", { name: EVENT_COPY.delete })).toBeInTheDocument();
  });
});

describe("EventDetails visibility line (D-28)", () => {
  it.each([
    ["private", "lucide-lock"],
    ["shared", "lucide-users"],
    ["family", "lucide-house"],
  ] as const)("shows the %s label with its icon", (visibility, iconClass) => {
    show({ ...base, visibility });
    const line = screen.getByText(VISIBILITY_LABELS[visibility]);
    const icon = line.parentElement?.querySelector(`svg.${iconClass}`);
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });
});

describe("EventDetails for an imported event (T23, #78)", () => {
  const imported = makeEvent({
    id: "imp",
    title: "Open house",
    visibility: "family",
    calendar_type: "family",
    assignedMemberIds: ["m-mia"],
    feedId: "feed-1",
    feedName: "Example School",
  });

  it("shows the source with its icon, the assign form, and no Edit or Delete", () => {
    render(
      <EventDetails
        event={imported}
        members={members}
        timeZone="UTC"
        canEdit={canEditEvent(imported, ME)}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );
    const source = screen.getByText("Imported from Example School");
    expect(source.parentElement?.querySelector("svg.lucide-calendar-arrow-down")).not.toBeNull();
    expect(screen.queryByRole("button", { name: EVENT_COPY.edit })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: EVENT_COPY.delete })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: FEED_COPY.assignSave })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: EVENT_COPY.membersLabel })).toBeInTheDocument();
    expect(screen.getByText(FEED_COPY.assignHint)).toBeInTheDocument();
  });

  it("shows no source and no assign form for an ordinary event", () => {
    show();
    expect(screen.queryByText(/Imported from/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FEED_COPY.assignSave })).not.toBeInTheDocument();
  });
});

vi.mock("@/lib/events/actions", () => ({ setImportedEventAssignmentsAction: vi.fn() }));
