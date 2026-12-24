import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { REMINDER_COPY } from "@/lib/copy";
import { DEFAULT_REMINDER_SETTINGS } from "@/lib/reminders/queries";
import { RemindersSection } from "./reminders-section";

vi.mock("@/lib/reminders/actions", () => ({ saveReminderSettings: vi.fn(), turnOnReminders: vi.fn(), turnOffReminders: vi.fn() }));

describe("RemindersSection", () => {
  it("says reminders are not set up, and shows no controls, without push keys (criterion 4)", () => {
    render(<RemindersSection settings={DEFAULT_REMINDER_SETTINGS} publicKey={null} />);
    expect(screen.getByRole("region", { name: REMINDER_COPY.title })).toBeInTheDocument();
    expect(screen.getByText(REMINDER_COPY.notSetUp)).toBeInTheDocument();
    for (const role of ["button", "radio", "combobox"]) expect(screen.queryByRole(role)).toBeNull();
  });

  it("shows the choice and this device when the server has keys", async () => {
    render(<RemindersSection settings={DEFAULT_REMINDER_SETTINGS} publicKey="BAAA" />);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.getByRole("button", { name: REMINDER_COPY.submit })).toBeInTheDocument();
    // jsdom has no push, so the device part ends on that line.
    expect(await screen.findByText(REMINDER_COPY.device.unsupported)).toBeInTheDocument();
    expect(screen.queryByText(REMINDER_COPY.notSetUp)).toBeNull();
  });
});
