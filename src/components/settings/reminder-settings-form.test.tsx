import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { REMINDER_COPY } from "@/lib/copy";
import { saveReminderSettings } from "@/lib/reminders/actions";
import { DEFAULT_REMINDER_SETTINGS } from "@/lib/reminders/queries";
import { ReminderSettingsForm } from "./reminder-settings-form";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/reminders/actions", () => ({ saveReminderSettings: vi.fn() }));

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const radio = (name: string) => screen.getByRole("radio", { name });
const save = () => fireEvent.click(screen.getByRole("button", { name: REMINDER_COPY.submit }));

beforeEach(() => {
  vi.mocked(saveReminderSettings).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

describe("ReminderSettingsForm", () => {
  it("starts on Off, with no other field", () => {
    render(<ReminderSettingsForm settings={DEFAULT_REMINDER_SETTINGS} />);
    expect(screen.getByRole("group", { name: REMINDER_COPY.modeLabel })).toBeInTheDocument();
    expect(radio(REMINDER_COPY.modes.off.label)).toBeChecked();
    expect(radio(REMINDER_COPY.modes.off.label)).toHaveAccessibleDescription(REMINDER_COPY.modes.off.hint);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("shows the lead time and the all-day hour for Before each event", async () => {
    render(<ReminderSettingsForm settings={DEFAULT_REMINDER_SETTINGS} />);
    fireEvent.click(radio(REMINDER_COPY.modes.each.label));
    const lead = screen.getByLabelText(REMINDER_COPY.leadLabel);
    expect(lead).toHaveValue("30");
    expect([...lead.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "10 minutes before",
      "30 minutes before",
      "1 hour before",
      "1 day before",
    ]);
    const morning = screen.getByLabelText(REMINDER_COPY.allDayHourLabel);
    expect(morning).toHaveValue("7");
    expect([...morning.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["6 AM", "7 AM", "8 AM", "9 AM"]);
    fireEvent.change(lead, { target: { value: "1440" } });
    save();
    await waitFor(() =>
      expect(saveReminderSettings).toHaveBeenCalledWith({ mode: "each", leadMinutes: 1440, morningHour: 7, timeZone }),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(REMINDER_COPY.savedToast));
  });

  it("shows only the hour for the digest, and keeps the values that are hidden", async () => {
    render(<ReminderSettingsForm settings={{ mode: "each", leadMinutes: 60, morningHour: 8, timeZone: "UTC" }} />);
    fireEvent.click(radio(REMINDER_COPY.modes.digest.label));
    expect(screen.queryByLabelText(REMINDER_COPY.leadLabel)).toBeNull();
    expect(screen.getByLabelText(REMINDER_COPY.digestHourLabel)).toHaveValue("8");
    fireEvent.change(screen.getByLabelText(REMINDER_COPY.digestHourLabel), { target: { value: "9" } });
    save();
    await waitFor(() =>
      expect(saveReminderSettings).toHaveBeenCalledWith({ mode: "digest", leadMinutes: 60, morningHour: 9, timeZone }),
    );
  });

  it("shows errors in place, and no toast", async () => {
    vi.mocked(saveReminderSettings).mockResolvedValue({ ok: false, fieldErrors: { morningHour: REMINDER_COPY.morningInvalid } });
    render(<ReminderSettingsForm settings={{ ...DEFAULT_REMINDER_SETTINGS, mode: "digest" }} />);
    save();
    expect(await screen.findByText(REMINDER_COPY.morningInvalid)).toBeInTheDocument();
    expect(screen.getByLabelText(REMINDER_COPY.digestHourLabel)).toHaveAccessibleDescription(REMINDER_COPY.morningInvalid);
    vi.mocked(saveReminderSettings).mockResolvedValue({ ok: false, formError: REMINDER_COPY.saveFailed });
    save();
    expect(await screen.findByText(REMINDER_COPY.saveFailed)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
