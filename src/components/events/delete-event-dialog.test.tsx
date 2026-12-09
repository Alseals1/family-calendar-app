import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY, REPEAT_COPY } from "@/lib/copy";
import { deleteEventAction, deleteOccurrenceAction } from "@/lib/events/actions";
import { makeEvent } from "@/lib/events/fixtures";
import { DeleteEventDialog } from "./delete-event-dialog";

vi.mock("@/lib/events/actions", () => ({ deleteEventAction: vi.fn(), deleteOccurrenceAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

let confirm: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.mocked(deleteEventAction).mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  confirm = vi.spyOn(window, "confirm");
});
afterEach(() => confirm.mockRestore());

function open(handlers = { onClose: () => {}, onDeleted: () => {} }) {
  render(<DeleteEventDialog open eventId="evt-1" {...handlers} />);
}

describe("DeleteEventDialog", () => {
  it("asks in an in-app dialog, never with window.confirm", () => {
    open();
    expect(screen.getByRole("dialog", { name: EVENT_COPY.deleteConfirmTitle })).toBeVisible();
    expect(screen.getByText(EVENT_COPY.deleteConfirmBody)).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("deletes on confirm, toasts and reports it", async () => {
    vi.mocked(deleteEventAction).mockResolvedValue({ status: "ok", id: "evt-1" });
    const onDeleted = vi.fn();
    open({ onClose: () => {}, onDeleted });
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.deleteConfirm }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(deleteEventAction).toHaveBeenCalledWith("evt-1");
    expect(toast.success).toHaveBeenCalledWith(EVENT_COPY.deleted);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("does nothing on Cancel", () => {
    const onClose = vi.fn();
    const onDeleted = vi.fn();
    open({ onClose, onDeleted });
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.cancel }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(deleteEventAction).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("shows the server's error in a toast and stays open", async () => {
    vi.mocked(deleteEventAction).mockResolvedValue({ status: "error", formError: EVENT_COPY.forbidden });
    const onDeleted = vi.fn();
    open({ onClose: () => {}, onDeleted });
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.deleteConfirm }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(EVENT_COPY.forbidden));
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("falls back to the generic message when the server gives none", async () => {
    vi.mocked(deleteEventAction).mockResolvedValue({ status: "error" });
    open();
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.deleteConfirm }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(EVENT_COPY.deleteFailed));
  });
});

describe("DeleteEventDialog for an occurrence (T21)", () => {
  const occurrence = makeEvent({
    id: "11111111-1111-4111-8111-111111111111",
    key: "11111111-1111-4111-8111-111111111111:2026-12-08",
    seriesId: "11111111-1111-4111-8111-111111111111",
    occurrenceDate: "2026-12-08",
    repeat: { rule: "weekly", until: null, timeZone: "UTC" },
  });

  it("offers the three scopes and deletes with the chosen one", async () => {
    vi.mocked(deleteOccurrenceAction).mockResolvedValue({ status: "ok", id: occurrence.id });
    const onDeleted = vi.fn();
    render(<DeleteEventDialog open eventId={occurrence.id} event={occurrence} onClose={() => {}} onDeleted={onDeleted} />);
    expect(screen.getByRole("dialog", { name: REPEAT_COPY.deleteScopeTitle })).toBeVisible();
    expect(screen.getByRole("radio", { name: REPEAT_COPY.scopes.this })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: REPEAT_COPY.scopes.following }));
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.delete }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(deleteOccurrenceAction).toHaveBeenCalledWith({
      eventId: occurrence.id,
      occurrenceDate: "2026-12-08",
      scope: "following",
    });
    expect(deleteEventAction).not.toHaveBeenCalled();
  });

  it("offers only following and all for a cancelled occurrence (spec criterion 15)", () => {
    render(
      <DeleteEventDialog open eventId={occurrence.id} event={{ ...occurrence, isCancelled: true }} onClose={() => {}} onDeleted={() => {}} />,
    );
    expect(screen.queryByRole("radio", { name: REPEAT_COPY.scopes.this })).toBeNull();
    expect(screen.getByRole("radio", { name: REPEAT_COPY.scopes.following })).toBeChecked();
    expect(screen.getByRole("radio", { name: REPEAT_COPY.scopes.all })).toBeInTheDocument();
  });

  it("shows the refusal from the server as a toast", async () => {
    vi.mocked(deleteOccurrenceAction).mockResolvedValue({ status: "error", formError: EVENT_COPY.forbidden });
    render(<DeleteEventDialog open eventId={occurrence.id} event={occurrence} onClose={() => {}} onDeleted={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.delete }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(EVENT_COPY.forbidden));
  });
});
