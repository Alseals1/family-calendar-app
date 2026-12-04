import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { createInvitation } from "@/lib/family/actions";
import { AUTH_COPY, INVITE_COPY } from "@/lib/copy";
import { InviteForm } from "./invite-form";
import { InviteLinkProvider } from "./invite-link-context";

vi.mock("sonner", () => ({ toast: { success: vi.fn(() => "toast-1"), dismiss: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({
  createInvitation: vi.fn(async () => ({ status: "idle" })),
}));

const PATH = `/invite/${"0123456789abcdef".repeat(4)}`;
const writeText = vi.fn();

function renderWithProvider() {
  return render(
    <InviteLinkProvider>
      <InviteForm />
    </InviteLinkProvider>,
  );
}

beforeEach(() => {
  vi.mocked(createInvitation).mockReset();
  vi.mocked(createInvitation).mockResolvedValue({ status: "idle" });
  vi.mocked(toast.success).mockClear();
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

// Wait for the idle button, then type the email and submit. After a create, the button can still read
// "Creating…" for a tick, and React resets the form when the action ends, so an email typed earlier is lost.
async function submit(email?: string) {
  const button = await screen.findByRole("button", { name: INVITE_COPY.inviteSubmit });
  if (email !== undefined) {
    fireEvent.change(screen.getByLabelText(INVITE_COPY.emailLabel), { target: { value: email } });
  }
  fireEvent.submit(button.closest("form")!);
}

async function createLink() {
  vi.mocked(createInvitation).mockResolvedValue({
    status: "created",
    invitePath: PATH,
    email: "sam@example.test",
  });
  renderWithProvider();
  fireEvent.change(screen.getByLabelText(INVITE_COPY.emailLabel), { target: { value: "sam@example.test" } });
  await submit();
  return screen.findByLabelText(INVITE_COPY.linkLabel);
}

describe("InviteForm", () => {
  it("labels the email field", () => {
    renderWithProvider();
    expect(screen.getByLabelText(INVITE_COPY.emailLabel)).toHaveAttribute("type", "email");
  });

  it("shows an error for a bad email and does not call the action", async () => {
    renderWithProvider();
    fireEvent.change(screen.getByLabelText(INVITE_COPY.emailLabel), { target: { value: "nope" } });
    await submit();
    expect(screen.getByText(AUTH_COPY.emailInvalid)).toBeInTheDocument();
    expect(createInvitation).not.toHaveBeenCalled();
  });

  it("shows a refusal from the server inline", async () => {
    vi.mocked(createInvitation).mockResolvedValue({
      status: "error",
      formError: INVITE_COPY.errors.already_member,
      email: "pat@example.test",
    });
    renderWithProvider();
    fireEvent.change(screen.getByLabelText(INVITE_COPY.emailLabel), { target: { value: "pat@example.test" } });
    await submit();
    expect(await screen.findByText(INVITE_COPY.errors.already_member)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("toasts and shows the full link, read-only, with the note that no email is sent", async () => {
    const field = await createLink();
    expect(field).toHaveValue(`${window.location.origin}${PATH}`);
    expect(field).toHaveAttribute("readonly");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(INVITE_COPY.sentToast));
    expect(screen.getByText(INVITE_COPY.linkNote)).toBeInTheDocument();
  });

  it("copies the link and says so", async () => {
    await createLink();
    fireEvent.click(screen.getByRole("button", { name: INVITE_COPY.copyLink }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}${PATH}`));
    expect(await screen.findByText(INVITE_COPY.linkCopied)).toBeInTheDocument();
  });

  it("selects the link when the clipboard is not available", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    const field = (await createLink()) as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: INVITE_COPY.copyLink }));
    await waitFor(() => expect(field.selectionEnd).toBe(field.value.length));
    expect(screen.queryByText(INVITE_COPY.linkCopied)).toBeNull();
  });

  it("toasts once per created link and hides the panel when a later create fails", async () => {
    await createLink();
    await submit("sam@example.test");
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(vi.mocked(toast.success).mock.calls.every(([text]) => text === INVITE_COPY.sentToast)).toBe(true);

    vi.mocked(createInvitation).mockResolvedValue({
      status: "error",
      formError: INVITE_COPY.errors.already_member,
      email: "pat@example.test",
    });
    await submit("pat@example.test");
    expect(await screen.findByText(INVITE_COPY.errors.already_member)).toBeInTheDocument();
    expect(screen.queryByLabelText(INVITE_COPY.linkLabel)).toBeNull();
    expect(toast.success).toHaveBeenCalledTimes(2);
  });
});
