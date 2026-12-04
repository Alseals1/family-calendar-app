import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { createInvitation, revokeInvitation } from "@/lib/family/actions";
import { INVITE_COPY } from "@/lib/copy";
import { InviteForm } from "./invite-form";
import { InviteLinkProvider } from "./invite-link-context";
import { PendingInvitations } from "./pending-invitations";

vi.mock("sonner", () => ({ toast: { success: vi.fn(() => "toast-1"), dismiss: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({
  createInvitation: vi.fn(),
  revokeInvitation: vi.fn(),
}));

const invitations = [
  { id: "00000000-0000-4000-8000-000000000001", email: "sam@example.test" },
  { id: "00000000-0000-4000-8000-000000000002", email: "riley@example.test" },
];

beforeEach(() => {
  vi.mocked(createInvitation).mockReset();
  vi.mocked(createInvitation).mockResolvedValue({
    status: "created",
    invitePath: `/invite/${"0123456789abcdef".repeat(4)}`,
    email: "sam@example.test",
  });
  vi.mocked(revokeInvitation).mockReset();
  vi.mocked(revokeInvitation).mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.dismiss).mockClear();
});

async function createForSam() {
  render(
    <InviteLinkProvider>
      <InviteForm />
      <PendingInvitations invitations={invitations} />
    </InviteLinkProvider>,
  );
  fireEvent.change(screen.getByLabelText(INVITE_COPY.emailLabel), { target: { value: "sam@example.test" } });
  fireEvent.submit(screen.getByRole("button", { name: INVITE_COPY.inviteSubmit }).closest("form")!);
  await screen.findByLabelText(INVITE_COPY.linkLabel);
}

function revoke(email: string) {
  const item = screen.getByRole("listitem", { name: email });
  fireEvent.click(within(item).getByRole("button", { name: INVITE_COPY.revoke }));
  fireEvent.click(within(item).getByRole("button", { name: INVITE_COPY.confirmRevoke }));
  return item;
}

describe("invite link and pending list together", () => {
  it("removes the link and the sent toast when its invitation is revoked", async () => {
    await createForSam();
    revoke("sam@example.test");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(INVITE_COPY.revokedToast));
    expect(screen.queryByLabelText(INVITE_COPY.linkLabel)).toBeNull();
    expect(screen.queryByRole("button", { name: INVITE_COPY.copyLink })).toBeNull();
    expect(toast.dismiss).toHaveBeenCalledWith("toast-1");
  });

  it("keeps the link when a different invitation is revoked", async () => {
    await createForSam();
    revoke("riley@example.test");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(INVITE_COPY.revokedToast));
    expect(screen.getByLabelText(INVITE_COPY.linkLabel)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: INVITE_COPY.copyLink })).toBeInTheDocument();
    expect(toast.dismiss).not.toHaveBeenCalled();
  });

  it("keeps the link and shows the alert when the revoke fails", async () => {
    vi.mocked(revokeInvitation).mockResolvedValue({ ok: false });
    await createForSam();
    const item = revoke("sam@example.test");
    expect(await within(item).findByRole("alert")).toHaveTextContent(INVITE_COPY.revokeFailed);
    expect(screen.getByLabelText(INVITE_COPY.linkLabel)).toBeInTheDocument();
    expect(toast.dismiss).not.toHaveBeenCalled();
  });

  it("shows the new link after a re-invite and toasts sent once for each create", async () => {
    await createForSam();
    revoke("sam@example.test");
    await waitFor(() => expect(screen.queryByLabelText(INVITE_COPY.linkLabel)).toBeNull());
    fireEvent.change(screen.getByLabelText(INVITE_COPY.emailLabel), { target: { value: "sam@example.test" } });
    fireEvent.submit(screen.getByRole("button", { name: INVITE_COPY.inviteSubmit }).closest("form")!);
    expect(await screen.findByLabelText(INVITE_COPY.linkLabel)).toBeInTheDocument();
    const sent = vi.mocked(toast.success).mock.calls.filter(([text]) => text === INVITE_COPY.sentToast);
    expect(sent).toHaveLength(2);
  });
});
