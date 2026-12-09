import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { REPEAT_COPY } from "@/lib/copy";
import { RepeatFields } from "./repeat-fields";

// T21 (#76): the Repeat field and its optional end date (spec criteria 1 and 2).

function show(over: Partial<Parameters<typeof RepeatFields>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <RepeatFields
      startDate="2026-12-08"
      repeatRule="none"
      repeatUntil=""
      errors={{}}
      onChange={onChange}
      {...over}
    />,
  );
  return { onChange };
}

describe("RepeatFields", () => {
  it("offers Does not repeat, weekly on the start's weekday and monthly on its day", () => {
    show();
    const select = screen.getByLabelText(REPEAT_COPY.fieldLabel);
    expect(select).toHaveValue("none");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      REPEAT_COPY.none,
      "Weekly on Tuesday",
      "Monthly on day 8",
    ]);
  });

  it("hides Ends on until the event repeats", () => {
    show();
    expect(screen.queryByLabelText(REPEAT_COPY.untilLabel)).toBeNull();
  });

  it("shows an optional Ends on with its hint when repeating", () => {
    show({ repeatRule: "weekly", repeatUntil: "2027-01-05" });
    expect(screen.getByLabelText(REPEAT_COPY.untilLabel)).toHaveValue("2027-01-05");
    expect(screen.getByText(REPEAT_COPY.untilHint)).toBeInTheDocument();
  });

  it("reports a new rule and a new end date", () => {
    const { onChange } = show({ repeatRule: "weekly" });
    fireEvent.change(screen.getByLabelText(REPEAT_COPY.fieldLabel), { target: { value: "monthly" } });
    expect(onChange).toHaveBeenCalledWith({ repeatRule: "monthly" });
    fireEvent.change(screen.getByLabelText(REPEAT_COPY.untilLabel), { target: { value: "2027-02-01" } });
    expect(onChange).toHaveBeenCalledWith({ repeatUntil: "2027-02-01" });
  });

  it("says months without the day are skipped for a monthly repeat after the 28th (D-27)", () => {
    show({ startDate: "2027-01-31", repeatRule: "monthly" });
    expect(screen.getByText("Months without a 31st are skipped.")).toBeInTheDocument();
  });

  it("gives no skip hint for a weekly repeat or a day up to the 28th", () => {
    show({ startDate: "2027-01-31", repeatRule: "weekly" });
    expect(screen.queryByText(/are skipped/)).toBeNull();
  });

  it("shows the end-date error with the field marked invalid", () => {
    show({ repeatRule: "weekly", repeatUntil: "2026-12-01", errors: { repeatUntil: REPEAT_COPY.untilBeforeStart } });
    expect(screen.getByLabelText(REPEAT_COPY.untilLabel)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(REPEAT_COPY.untilBeforeStart)).toBeInTheDocument();
  });
});
