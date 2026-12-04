import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY } from "@/lib/copy";
import { deleteEventAction } from "@/lib/events/actions";
import { DeleteEventDialog } from "./delete-event-dialog";

vi.mock("@/lib/events/actions", () => ({ deleteEventAction: vi.fn() }));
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
