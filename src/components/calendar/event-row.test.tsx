import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { EventList } from "./event-list";

// WCAG 2.5.3 (label in name), which axe checks on /calendar and /home: a row's accessible name has to
// contain the text it shows, and the title and time have to be apart in that text.

describe("an event row", () => {
  it("is named by its title and the time it shows", () => {
    render(
      <EventList
        events={[makeEvent({ id: "a", title: "Dentist" })]}
        members={MEMBERS}
        timeZone="UTC"
        onOpenEvent={vi.fn()}
      />,
    );
    const row = screen.getByRole("button");
    expect(row).toHaveAccessibleName("Dentist, 3:00 PM – 4:00 PM");
    expect(row.textContent).toBe("Dentist 3:00 PM – 4:00 PM");
  });
});
