import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { updateMyColor } from "@/lib/family/actions";
import { COLOR_NAMES, FAMILY_COPY } from "@/lib/copy";
import { OwnColorForm } from "./own-color-form";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({ updateMyColor: vi.fn() }));

beforeEach(() => {
  vi.mocked(updateMyColor).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

describe("OwnColorForm", () => {
  it("shows the palette with the current color checked", () => {
    render(<OwnColorForm currentColor="#16a34a" />);
    expect(screen.getByRole("radiogroup", { name: FAMILY_COPY.colorLabel })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: COLOR_NAMES.green })).toBeChecked();
  });

  it("saves the chosen color, toasts and calls onDone", async () => {
    const onDone = vi.fn();
    render(<OwnColorForm currentColor="#16a34a" onDone={onDone} />);
    fireEvent.click(screen.getByRole("radio", { name: COLOR_NAMES.purple }));
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.saveColor }));
    await waitFor(() => expect(updateMyColor).toHaveBeenCalledWith({ color: "#9333ea" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith(FAMILY_COPY.colorSavedToast);
  });

  it("says so and stays open when saving fails", async () => {
    vi.mocked(updateMyColor).mockResolvedValue({ ok: false });
    const onDone = vi.fn();
    render(<OwnColorForm currentColor="#16a34a" onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.saveColor }));
    expect(await screen.findByText(FAMILY_COPY.colorSaveFailed)).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("calls onCancel from Cancel without saving", () => {
    const onCancel = vi.fn();
    render(<OwnColorForm currentColor="#16a34a" onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(onCancel).toHaveBeenCalled();
    expect(updateMyColor).not.toHaveBeenCalled();
  });
});
