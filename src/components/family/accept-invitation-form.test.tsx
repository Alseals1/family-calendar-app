import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { acceptInvitation } from "@/lib/family/actions";
import { COLOR_NAMES, FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { AcceptInvitationForm } from "./accept-invitation-form";

const replace = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({
  acceptInvitation: vi.fn(async () => ({ status: "idle" })),
}));

const TOKEN = "0123456789abcdef".repeat(4);

beforeEach(() => {
  vi.mocked(acceptInvitation).mockReset();
  vi.mocked(acceptInvitation).mockResolvedValue({ status: "idle" });
  vi.mocked(toast.success).mockClear();
  replace.mockClear();
});

function submit() {
  fireEvent.submit(screen.getByRole("button", { name: INVITE_COPY.acceptSubmit }).closest("form")!);
}

describe("AcceptInvitationForm", () => {
  it("labels the name and color fields, prefills the name and carries the token", () => {
    const { container } = render(<AcceptInvitationForm token={TOKEN} defaultDisplayName="Sam Example" />);
    expect(screen.getByLabelText(FAMILY_COPY.displayNameLabel)).toHaveValue("Sam Example");
    expect(screen.getByRole("radiogroup", { name: FAMILY_COPY.colorLabel })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: COLOR_NAMES.blue })).toBeChecked();
    expect(container.querySelector('input[type="hidden"][name="token"]')).toHaveValue(TOKEN);
  });

  it("shows the error for an empty name and does not call the action", () => {
    render(<AcceptInvitationForm token={TOKEN} defaultDisplayName="" />);
    submit();
    expect(screen.getByText(FAMILY_COPY.displayNameRequired)).toBeInTheDocument();
    expect(acceptInvitation).not.toHaveBeenCalled();
  });

  it("shows a refusal from the server inline", async () => {
    vi.mocked(acceptInvitation).mockResolvedValue({
      status: "error",
      formError: INVITE_COPY.errors.invitation_wrong_email,
    });
    render(<AcceptInvitationForm token={TOKEN} defaultDisplayName="Sam" />);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(INVITE_COPY.errors.invitation_wrong_email);
    expect(toast.success).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("toasts and goes to the calendar once accepted", async () => {
    vi.mocked(acceptInvitation).mockResolvedValue({ status: "accepted" });
    render(<AcceptInvitationForm token={TOKEN} defaultDisplayName="Sam" />);
    submit();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(INVITE_COPY.acceptedToast));
    expect(replace).toHaveBeenCalledWith("/calendar");
  });
});
