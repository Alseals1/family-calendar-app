import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { DaySection } from "./day-section";

const section = (dense?: boolean) =>
  render(
    <DaySection
      date="2026-06-03"
      events={[makeEvent({ id: "Piano" })]}
      members={MEMBERS}
      timeZone="UTC"
      large
      dense={dense}
    />,
  );

// #140: the wall display's "Next 7 days" tightens each day; every other list keeps its heading.
describe("a dense day", () => {
  it("tightens the heading and passes dense to the rows", () => {
    section(true);
    const heading = screen.getByRole("heading", { level: 3 });
    expect(heading).toHaveClass("lg:landscape:leading-none", "text-lg");
    expect(heading.parentElement).toHaveClass("lg:landscape:min-h-0", "lg:landscape:pb-0.5");
    expect(screen.getByRole("region")).toHaveClass("lg:landscape:gap-0.5");
    expect(screen.getByText("Piano").closest("[data-event-row]")).toHaveClass("lg:landscape:py-0.5");
  });

  it("keeps the heading as it was without dense", () => {
    const { container } = section();
    expect(screen.getByRole("heading", { level: 3 }).parentElement).toHaveClass("min-h-11");
    expect(container.innerHTML).not.toContain("lg:landscape:");
  });
});
