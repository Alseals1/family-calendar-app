import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { revokeInvitation } from "@/lib/family/actions";
import { INVITE_COPY } from "@/lib/copy";
import { InviteLinkProvider } from "./invite-link-context";
import { PendingInvitations } from "./pending-invitations";

vi.mock("sonner", () => ({ toast: { success: vi.fn(() => "toast-1"), dismiss: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({ revokeInvitation: vi.fn(async () => ({ ok: true })) }));

const invitations = [
  { id: "00000000-0000-4000-8000-000000000001", email: "sam@example.test" },
  { id: "00000000-0000-4000-8000-000000000002", email: "riley@example.test" },
];

beforeEach(() => {
  vi.mocked(revokeInvitation).mockReset();
  vi.mocked(revokeInvitation).mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

function renderWithProvider() {
  return render(
    <InviteLinkProvider>
      <PendingInvitations invitations={invitations} />
    </InviteLinkProvider>,
  );
}

function row(email: string) {
  return screen.getByRole("listitem", { name: email });
}

describe("PendingInvitations", () => {
  it("lists each pending email under its heading", () => {
    renderWithProvider();
    expect(screen.getByRole("heading", { name: INVITE_COPY.pendingHeading })).toBeInTheDocument();
    expect(row("sam@example.test")).toHaveTextContent("sam@example.test");
    expect(row("riley@example.test")).toHaveTextContent("riley@example.test");
  });

  it("asks to confirm before revoking, and Cancel puts the row back", () => {
    renderWithProvider();
    const sam = row("sam@example.test");
    fireEvent.click(within(sam).getByRole("button", { name: INVITE_COPY.revoke }));
    expect(within(sam).getByRole("button", { name: INVITE_COPY.confirmRevoke })).toBeInTheDocument();
    fireEvent.click(within(sam).getByRole("button", { name: INVITE_COPY.cancel }));
    expect(within(sam).getByRole("button", { name: INVITE_COPY.revoke })).toBeInTheDocument();
    expect(revokeInvitation).not.toHaveBeenCalled();
  });

  it("revokes on confirm, toasts and removes the row", async () => {
    renderWithProvider();
    const sam = row("sam@example.test");
    fireEvent.click(within(sam).getByRole("button", { name: INVITE_COPY.revoke }));
    fireEvent.click(within(sam).getByRole("button", { name: INVITE_COPY.confirmRevoke }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(INVITE_COPY.revokedToast));
    expect(revokeInvitation).toHaveBeenCalledWith(invitations[0].id);
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "sam@example.test" })).toBeNull());
    expect(row("riley@example.test")).toBeInTheDocument();
  });

  it("shows an error and keeps the row when revoking fails", async () => {
    vi.mocked(revokeInvitation).mockResolvedValue({ ok: false });
    renderWithProvider();
    const sam = row("sam@example.test");
    fireEvent.click(within(sam).getByRole("button", { name: INVITE_COPY.revoke }));
    fireEvent.click(within(sam).getByRole("button", { name: INVITE_COPY.confirmRevoke }));
    expect(await within(sam).findByRole("alert")).toHaveTextContent(INVITE_COPY.revokeFailed);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
