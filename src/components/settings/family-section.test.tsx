import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { FAMILY_COPY, SETTINGS_COPY } from "@/lib/copy";
import { renameFamily } from "@/lib/family/actions";
import { FamilySection } from "./family-section";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({ renameFamily: vi.fn(), leaveFamily: vi.fn() }));

beforeEach(() => {
  vi.mocked(renameFamily).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

describe("FamilySection", () => {
  it("gives the owner an editable family name and a leave button", () => {
    render(<FamilySection familyName="The Smiths" viewerIsOwner adultCount={2} otherAdultName="Sam" />);
    expect(screen.getByLabelText(FAMILY_COPY.familyNameLabel)).toHaveValue("The Smiths");
    expect(screen.getByRole("button", { name: SETTINGS_COPY.familyNameSubmit })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FAMILY_COPY.leaveFamily })).toBeInTheDocument();
    expect(screen.queryByText(SETTINGS_COPY.renameOwnerOnly)).not.toBeInTheDocument();
  });

  it("shows another adult the name read-only, with the owner-only hint, and a leave button", () => {
    render(<FamilySection familyName="The Smiths" viewerIsOwner={false} adultCount={2} otherAdultName="Alex" />);
    expect(screen.queryByLabelText(FAMILY_COPY.familyNameLabel)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: SETTINGS_COPY.familyNameSubmit })).not.toBeInTheDocument();
    expect(screen.getByText("The Smiths")).toBeInTheDocument();
    expect(screen.getByText(SETTINGS_COPY.renameOwnerOnly)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FAMILY_COPY.leaveFamily })).toBeInTheDocument();
  });

  it("renames the family and toasts", async () => {
    render(<FamilySection familyName="The Smiths" viewerIsOwner adultCount={1} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.familyNameLabel), { target: { value: " The Joneses " } });
    fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.familyNameSubmit }));
    await waitFor(() => expect(renameFamily).toHaveBeenCalledWith({ name: "The Joneses" }));
    expect(toast.success).toHaveBeenCalledWith(SETTINGS_COPY.familyRenamedToast);
  });

  it("refuses a blank name before calling the action", async () => {
    render(<FamilySection familyName="The Smiths" viewerIsOwner adultCount={1} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.familyNameLabel), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.familyNameSubmit }));
    expect(await screen.findByText(FAMILY_COPY.familyNameRequired)).toBeInTheDocument();
    expect(renameFamily).not.toHaveBeenCalled();
  });

  it("shows the failure when the rename is refused", async () => {
    vi.mocked(renameFamily).mockResolvedValue({ ok: false, formError: FAMILY_COPY.renameFailed });
    render(<FamilySection familyName="The Smiths" viewerIsOwner adultCount={1} />);
    fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.familyNameSubmit }));
    expect(await screen.findByText(FAMILY_COPY.renameFailed)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
