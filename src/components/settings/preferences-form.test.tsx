import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { CALENDAR_COPY, SETTINGS_COPY } from "@/lib/copy";
import { updatePreferences } from "@/lib/settings/actions";
import { PreferencesForm } from "./preferences-form";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/settings/actions", () => ({ updatePreferences: vi.fn() }));

beforeEach(() => {
  vi.mocked(updatePreferences).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

describe("PreferencesForm", () => {
  it("preselects the saved values", () => {
    render(<PreferencesForm weekStartsOn={1} defaultView="agenda" />);
    const group = screen.getByRole("group", { name: SETTINGS_COPY.weekStartsOnLabel });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: SETTINGS_COPY.monday })).toBeChecked();
    expect(screen.getByRole("radio", { name: SETTINGS_COPY.sunday })).not.toBeChecked();
    expect(screen.getByLabelText(SETTINGS_COPY.defaultViewLabel)).toHaveValue("agenda");
  });

  it("offers the three views with T14's labels", () => {
    render(<PreferencesForm weekStartsOn={0} defaultView="month" />);
    const options = screen.getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual([CALENDAR_COPY.views.month, CALENDAR_COPY.views.week, CALENDAR_COPY.views.agenda]);
  });

  it("sends the parsed values, toasts and keeps the choice", async () => {
    render(<PreferencesForm weekStartsOn={0} defaultView="month" />);
    fireEvent.click(screen.getByRole("radio", { name: SETTINGS_COPY.monday }));
    fireEvent.change(screen.getByLabelText(SETTINGS_COPY.defaultViewLabel), { target: { value: "week" } });
    fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.preferencesSubmit }));
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith({ weekStartsOn: 1, defaultView: "week" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(SETTINGS_COPY.preferencesSavedToast));
    expect(screen.getByRole("radio", { name: SETTINGS_COPY.monday })).toBeChecked();
  });

  it("shows an inline error when saving fails, and no toast", async () => {
    vi.mocked(updatePreferences).mockResolvedValue({ ok: false, formError: SETTINGS_COPY.preferencesSaveFailed });
    render(<PreferencesForm weekStartsOn={0} defaultView="month" />);
    fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.preferencesSubmit }));
    expect(await screen.findByText(SETTINGS_COPY.preferencesSaveFailed)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
