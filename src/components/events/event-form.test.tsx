import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { createEventAction, editOccurrenceAction, updateEventAction } from "@/lib/events/actions";
import { newEventFormValues, type EventFormValues } from "@/lib/events/form-values";
import type { AssignableMember } from "@/lib/events/members";
import { EventForm } from "./event-form";

vi.mock("@/lib/events/actions", () => ({
  createEventAction: vi.fn(),
  updateEventAction: vi.fn(),
  editOccurrenceAction: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Made-up data. The ids are valid UUIDs because the form runs the shared zod schema.
const MIA_ID = "3f2a1c9e-8b4d-4e6a-9c1f-2d7e5a0b4c18";
const members: AssignableMember[] = [
  { id: "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d", user_id: "u-pat", member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: MIA_ID, user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#16a34a" },
];

const NOW = new Date("2026-12-03T14:10:00Z");
const defaults = () => newEventFormValues({ now: NOW, timeZone: "UTC", scope: "my" });

function renderForm(
  over: {
    initialValues?: EventFormValues;
    eventId?: string;
    occurrence?: { eventId: string; occurrenceDate: string };
    canChangeVisibility?: boolean;
    timeZone?: string;
    onSaved?: (id: string) => void;
    onCancel?: () => void;
  } = {},
) {
  const props = {
    members,
    initialValues: defaults(),
    canChangeVisibility: true,
    timeZone: "UTC",
    onSaved: () => {},
    onCancel: () => {},
    ...over,
  };
  return render(<EventForm {...props} />);
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.save }));

beforeEach(() => {
  vi.mocked(createEventAction).mockReset();
  vi.mocked(updateEventAction).mockReset();
  vi.mocked(editOccurrenceAction).mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("EventForm defaults (EVT-7, D-09)", () => {
  it("opens with an empty title, the rounded start, a one-hour end, Private and no members", () => {
    renderForm();
    expect(screen.getByLabelText(EVENT_COPY.titleLabel)).toHaveValue("");
    expect(screen.getByLabelText(EVENT_COPY.startDateLabel)).toHaveValue("2026-12-03");
    expect(screen.getByLabelText(EVENT_COPY.startTimeLabel)).toHaveValue("14:30");
    expect(screen.getByLabelText(EVENT_COPY.endDateLabel)).toHaveValue("2026-12-03");
    expect(screen.getByLabelText(EVENT_COPY.endTimeLabel)).toHaveValue("15:30");
    expect(screen.getByLabelText(EVENT_COPY.allDayLabel)).not.toBeChecked();
    expect(screen.getByRole("radio", { name: VISIBILITY_LABELS.private })).toBeChecked();
    for (const chip of screen.getAllByRole("checkbox", { name: /^(Pat|Mia)$/ })) {
      expect(chip).not.toBeChecked();
    }
  });

  it("labels every field", () => {
    renderForm();
    for (const label of [
      EVENT_COPY.titleLabel,
      EVENT_COPY.locationLabel,
      EVENT_COPY.descriptionLabel,
      EVENT_COPY.startDateLabel,
      EVENT_COPY.startTimeLabel,
      EVENT_COPY.endDateLabel,
      EVENT_COPY.endTimeLabel,
      EVENT_COPY.allDayLabel,
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole("group", { name: EVENT_COPY.membersLabel })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: EVENT_COPY.visibilityLabel })).toBeInTheDocument();
  });

  it("offers the visibility labels exactly, in order", () => {
    renderForm();
    expect(screen.getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual([
      "Private — Only you",
      "Shared — You and your spouse",
      "Family — Visible to the family",
    ]);
  });
});

describe("EventForm all-day", () => {
  it("removes the time inputs when All day is on and keeps the dates", () => {
    renderForm();
    fireEvent.click(screen.getByLabelText(EVENT_COPY.allDayLabel));
    expect(screen.queryByLabelText(EVENT_COPY.startTimeLabel)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(EVENT_COPY.endTimeLabel)).not.toBeInTheDocument();
    expect(screen.getByLabelText(EVENT_COPY.startDateLabel)).toBeInTheDocument();
    expect(screen.getByLabelText(EVENT_COPY.endDateLabel)).toBeInTheDocument();
  });

  it("sends midnight-UTC times with an exclusive end", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "ok", id: "evt-1" });
    renderForm({ timeZone: "Pacific/Auckland" });
    type(EVENT_COPY.titleLabel, "Holiday");
    fireEvent.click(screen.getByLabelText(EVENT_COPY.allDayLabel));
    save();
    await waitFor(() => expect(createEventAction).toHaveBeenCalledTimes(1));
    expect(createEventAction).toHaveBeenCalledWith(
      expect.objectContaining({
        isAllDay: true,
        startTime: "2026-12-03T00:00:00.000Z",
        endTime: "2026-12-04T00:00:00.000Z",
      }),
    );
  });

  it("shows the end error when the end date is before the start date", () => {
    renderForm();
    type(EVENT_COPY.titleLabel, "Trip");
    fireEvent.click(screen.getByLabelText(EVENT_COPY.allDayLabel));
    type(EVENT_COPY.endDateLabel, "2026-12-01");
    save();
    expect(screen.getByText(EVENT_COPY.endBeforeStart)).toBeInTheDocument();
    expect(createEventAction).not.toHaveBeenCalled();
  });
});

describe("EventForm validation", () => {
  it("shows an error and does not call the action when the end is not after the start", () => {
    renderForm();
    type(EVENT_COPY.titleLabel, "Dentist");
    type(EVENT_COPY.endTimeLabel, "14:00");
    save();
    expect(screen.getByText(EVENT_COPY.endBeforeStart)).toBeInTheDocument();
    expect(createEventAction).not.toHaveBeenCalled();
  });

  it("requires a title", () => {
    renderForm();
    save();
    expect(screen.getByText(EVENT_COPY.titleRequired)).toBeInTheDocument();
    expect(createEventAction).not.toHaveBeenCalled();
  });
});

describe("EventForm submit", () => {
  it("creates the event with UTC times, toasts and reports the id", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "ok", id: "evt-1" });
    const onSaved = vi.fn();
    renderForm({ onSaved });
    type(EVENT_COPY.titleLabel, "Dentist");
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("evt-1"));
    expect(createEventAction).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Dentist",
        isAllDay: false,
        startTime: "2026-12-03T14:30:00.000Z",
        endTime: "2026-12-03T15:30:00.000Z",
        visibility: "private",
        assignedMemberIds: [],
      }),
    );
    expect(toast.success).toHaveBeenCalledWith(EVENT_COPY.created);
  });

  it("converts local time to UTC in the browser's zone", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "ok", id: "evt-1" });
    renderForm({
      timeZone: "America/New_York",
      initialValues: newEventFormValues({ now: NOW, timeZone: "America/New_York", scope: "my" }),
    });
    type(EVENT_COPY.titleLabel, "Dentist");
    save();
    await waitFor(() => expect(createEventAction).toHaveBeenCalledTimes(1));
    expect(createEventAction).toHaveBeenCalledWith(
      expect.objectContaining({
        startTime: "2026-12-03T14:30:00.000Z",
        endTime: "2026-12-03T15:30:00.000Z",
      }),
    );
  });

  it("sends the chosen members and visibility", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "ok", id: "evt-2" });
    renderForm();
    type(EVENT_COPY.titleLabel, "Soccer Practice");
    fireEvent.click(screen.getByRole("checkbox", { name: "Mia" }));
    fireEvent.click(screen.getByRole("radio", { name: VISIBILITY_LABELS.family }));
    save();
    await waitFor(() => expect(createEventAction).toHaveBeenCalledTimes(1));
    expect(createEventAction).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "family", assignedMemberIds: [MIA_ID] }),
    );
  });

  it("shows a server field error under the field", async () => {
    vi.mocked(createEventAction).mockResolvedValue({
      status: "error",
      fieldErrors: { title: "Server says no." },
    });
    renderForm();
    type(EVENT_COPY.titleLabel, "Dentist");
    save();
    expect(await screen.findByText("Server says no.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(EVENT_COPY.saveFailed);
  });

  it("shows a server form error inline and in a toast", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "error", formError: EVENT_COPY.forbidden });
    const onSaved = vi.fn();
    renderForm({ onSaved });
    type(EVENT_COPY.titleLabel, "Dentist");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent(EVENT_COPY.forbidden);
    expect(toast.error).toHaveBeenCalledWith(EVENT_COPY.forbidden);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("calls onCancel from the Cancel button without saving", () => {
    const onCancel = vi.fn();
    renderForm({ onCancel });
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.cancel }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(createEventAction).not.toHaveBeenCalled();
  });
});

describe("EventForm edit mode", () => {
  it("updates the event by id and toasts", async () => {
    vi.mocked(updateEventAction).mockResolvedValue({ status: "ok", id: "evt-9" });
    const onSaved = vi.fn();
    renderForm({ eventId: "evt-9", initialValues: { ...defaults(), title: "Old title" }, onSaved });
    expect(screen.getByLabelText(EVENT_COPY.titleLabel)).toHaveValue("Old title");
    type(EVENT_COPY.titleLabel, "New title");
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("evt-9"));
    expect(updateEventAction).toHaveBeenCalledWith("evt-9", expect.objectContaining({ title: "New title" }));
    expect(createEventAction).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(EVENT_COPY.updated);
  });

  it("disables the visibility radios and explains why when the viewer is not the creator", () => {
    renderForm({
      eventId: "evt-9",
      canChangeVisibility: false,
      initialValues: { ...defaults(), title: "Family dinner", visibility: "family" },
    });
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    expect(screen.getByRole("radio", { name: VISIBILITY_LABELS.family })).toBeChecked();
    expect(screen.getByText(EVENT_COPY.visibilityLocked)).toBeInTheDocument();
  });
});

describe("EventForm start moves the end (keeps the length)", () => {
  it("moves End date by the same number of days when Start date changes", () => {
    renderForm();
    type(EVENT_COPY.startDateLabel, "2026-12-10");
    expect(screen.getByLabelText(EVENT_COPY.endDateLabel)).toHaveValue("2026-12-10");
    expect(screen.getByLabelText(EVENT_COPY.endTimeLabel)).toHaveValue("15:30");
  });

  it("moves End time with Start time, keeping one hour", () => {
    renderForm();
    type(EVENT_COPY.startTimeLabel, "16:00");
    expect(screen.getByLabelText(EVENT_COPY.endTimeLabel)).toHaveValue("17:00");
  });

  it("saves an event on a later date without touching the end", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "ok", id: "evt-1" });
    renderForm();
    type(EVENT_COPY.titleLabel, "Dentist");
    type(EVENT_COPY.startDateLabel, "2026-12-10");
    save();
    await waitFor(() => expect(createEventAction).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(EVENT_COPY.endBeforeStart)).not.toBeInTheDocument();
    expect(vi.mocked(createEventAction).mock.calls[0][0]).toMatchObject({
      startTime: "2026-12-10T14:30:00.000Z",
      endTime: "2026-12-10T15:30:00.000Z",
    });
  });

  it("still blocks an end set before the start by hand", () => {
    renderForm();
    type(EVENT_COPY.titleLabel, "Backwards");
    type(EVENT_COPY.endTimeLabel, "13:00");
    save();
    expect(screen.getByText(EVENT_COPY.endBeforeStart)).toBeInTheDocument();
    expect(createEventAction).not.toHaveBeenCalled();
  });
});

describe("EventForm repeat (T21)", () => {
  const SERIES = "11111111-1111-4111-8111-111111111111";
  const occurrence = { eventId: SERIES, occurrenceDate: "2026-12-10" };
  const seriesValues = (): EventFormValues => ({
    ...defaults(),
    title: "Practice",
    startDate: "2026-12-10",
    endDate: "2026-12-10",
    repeatRule: "weekly",
    repeatUntil: "",
  });

  it("creates a weekly series with an end date in the browser's zone", async () => {
    vi.mocked(createEventAction).mockResolvedValue({ status: "ok", id: "evt-1" });
    renderForm({ timeZone: "America/New_York" });
    type(EVENT_COPY.titleLabel, "Practice");
    fireEvent.change(screen.getByLabelText(REPEAT_COPY.fieldLabel), { target: { value: "weekly" } });
    type(REPEAT_COPY.untilLabel, "2027-03-01");
    save();
    await waitFor(() => expect(createEventAction).toHaveBeenCalled());
    expect(createEventAction).toHaveBeenCalledWith(
      expect.objectContaining({ repeatRule: "weekly", repeatUntil: "2027-03-01", timeZone: "America/New_York" }),
    );
  });

  it("asks which events to change before saving an occurrence, then saves with that scope", async () => {
    vi.mocked(editOccurrenceAction).mockResolvedValue({ status: "ok", id: SERIES });
    const onSaved = vi.fn();
    renderForm({ eventId: SERIES, occurrence, initialValues: seriesValues(), onSaved });
    type(EVENT_COPY.titleLabel, "Practice moved");
    save();
    const dialog = await screen.findByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
    expect(dialog).toBeVisible();
    expect(editOccurrenceAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: REPEAT_COPY.scopes.all }));
    const saves = screen.getAllByRole("button", { name: EVENT_COPY.save });
    fireEvent.click(saves[saves.length - 1]);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SERIES));
    expect(editOccurrenceAction).toHaveBeenCalledWith(
      { ...occurrence, scope: "all" },
      expect.objectContaining({ title: "Practice moved", repeatRule: "weekly" }),
    );
    expect(updateEventAction).not.toHaveBeenCalled();
  });

  it("names the series' own weekday on a one-off moved to another day, until the date is changed (review F2)", () => {
    // A Tuesday series whose 2026-12-08 occurrence was moved to Wednesday 2026-12-09.
    renderForm({
      eventId: SERIES,
      occurrence: { eventId: SERIES, occurrenceDate: "2026-12-08" },
      initialValues: { ...seriesValues(), startDate: "2026-12-09", endDate: "2026-12-09" },
    });
    expect(screen.getByRole("option", { name: REPEAT_COPY.weeklyOn(2) })).toBeInTheDocument();
    type(EVENT_COPY.startDateLabel, "2026-12-10");
    expect(screen.getByRole("option", { name: REPEAT_COPY.weeklyOn(4) })).toBeInTheDocument();
  });

  it("does not offer This event when the visibility changed (spec criterion 8)", async () => {
    renderForm({ eventId: SERIES, occurrence, initialValues: seriesValues() });
    fireEvent.click(screen.getByRole("radio", { name: VISIBILITY_LABELS.family }));
    save();
    await screen.findByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
    expect(screen.queryByRole("radio", { name: REPEAT_COPY.scopes.this })).toBeNull();
    expect(screen.getByRole("radio", { name: REPEAT_COPY.scopes.following })).toBeChecked();
  });

  it("does not offer This event when the repeat changed", async () => {
    renderForm({ eventId: SERIES, occurrence, initialValues: seriesValues() });
    fireEvent.change(screen.getByLabelText(REPEAT_COPY.fieldLabel), { target: { value: "monthly" } });
    save();
    await screen.findByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
    expect(screen.queryByRole("radio", { name: REPEAT_COPY.scopes.this })).toBeNull();
  });

  it("keeps the edit open and shows a refusal from the server", async () => {
    vi.mocked(editOccurrenceAction).mockResolvedValue({ status: "error", formError: REPEAT_COPY.seriesEnded });
    const onSaved = vi.fn();
    renderForm({ eventId: SERIES, occurrence, initialValues: seriesValues(), onSaved });
    save();
    await screen.findByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
    const saves = screen.getAllByRole("button", { name: EVENT_COPY.save });
    fireEvent.click(saves[saves.length - 1]);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(REPEAT_COPY.seriesEnded));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(REPEAT_COPY.seriesEnded);
  });
});
