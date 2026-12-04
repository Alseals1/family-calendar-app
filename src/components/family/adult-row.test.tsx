import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { removeAdult } from "@/lib/family/actions";
import { FAMILY_COPY, MEMBER_ERRORS } from "@/lib/copy";
import { AdultRow } from "./adult-row";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({
  removeAdult: vi.fn(),
  updateMyColor: vi.fn(async () => ({ ok: true })),
}));

const alex = { id: "00000000-0000-4000-8000-000000000001", name: "Alex", color: "#2563eb", isOwner: true, isMe: true, avatarUrl: null };
const sam = { id: "00000000-0000-4000-8000-000000000002", name: "Sam", color: "#16a34a", isOwner: false, isMe: false, avatarUrl: null };

beforeEach(() => {
  vi.mocked(removeAdult).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

function renderRow(member: typeof alex, viewerIsOwner: boolean) {
  return render(
    <ul>
      <AdultRow member={member} viewerIsOwner={viewerIsOwner} />
    </ul>,
  );
}

describe("AdultRow: who sees what", () => {
  it("the owner sees Remove on the other adult's row", () => {
    renderRow(sam, true);
    expect(screen.getByRole("button", { name: FAMILY_COPY.removeAdult })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FAMILY_COPY.changeColor })).not.toBeInTheDocument();
  });

  it("nobody sees Remove on their own row, the owner included; they see Change color", () => {
    renderRow(alex, true);
    expect(screen.queryByRole("button", { name: FAMILY_COPY.removeAdult })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: FAMILY_COPY.changeColor })).toBeInTheDocument();
  });

  it("a non-owner sees no Remove on the owner's row and no Change color", () => {
    renderRow({ ...alex, isMe: false }, false);
    expect(screen.queryByRole("button", { name: FAMILY_COPY.removeAdult })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FAMILY_COPY.changeColor })).not.toBeInTheDocument();
  });

  it("a non-owner sees Change color on their own row but no Remove", () => {
    renderRow({ ...sam, isMe: true }, false);
    expect(screen.getByRole("button", { name: FAMILY_COPY.changeColor })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FAMILY_COPY.removeAdult })).not.toBeInTheDocument();
  });

  it("opens the color form from Change color, and Cancel closes it", () => {
    renderRow(alex, true);
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.changeColor }));
    expect(screen.getByRole("radiogroup", { name: FAMILY_COPY.colorLabel })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});

describe("AdultRow: removing", () => {
  it("asks to confirm, in words that say what is deleted, and Cancel puts the row back", () => {
    renderRow(sam, true);
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.removeAdult }));
    expect(screen.getByText(FAMILY_COPY.removeAdultPrompt)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(screen.getByRole("button", { name: FAMILY_COPY.removeAdult })).toBeInTheDocument();
    expect(removeAdult).not.toHaveBeenCalled();
  });

  it("removes the adult after the confirm, toasts, and takes the row away", async () => {
    renderRow(sam, true);
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.removeAdult }));
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.confirmRemove }));
    await waitFor(() => expect(removeAdult).toHaveBeenCalledWith(sam.id));
    await waitFor(() => expect(screen.queryByRole("listitem")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith(FAMILY_COPY.adultRemovedToast);
  });

  it("keeps the row and shows the message when the removal is refused", async () => {
    vi.mocked(removeAdult).mockResolvedValue({ ok: false, error: MEMBER_ERRORS.member_not_found });
    renderRow(sam, true);
    const row = screen.getByRole("listitem");
    fireEvent.click(within(row).getByRole("button", { name: FAMILY_COPY.removeAdult }));
    fireEvent.click(within(row).getByRole("button", { name: FAMILY_COPY.confirmRemove }));
    expect(await within(row).findByText(MEMBER_ERRORS.member_not_found)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
