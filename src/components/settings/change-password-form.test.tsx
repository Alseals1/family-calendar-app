import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { changePassword } from "@/lib/auth/actions";
import { AUTH_COPY, SETTINGS_COPY } from "@/lib/copy";
import { ChangePasswordForm } from "./change-password-form";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/auth/actions", () => ({ changePassword: vi.fn() }));

beforeEach(() => {
  vi.mocked(changePassword).mockReset().mockResolvedValue({ status: "idle" });
  vi.mocked(toast.success).mockClear();
});

function fill(current: string, next: string) {
  fireEvent.change(screen.getByLabelText(AUTH_COPY.currentPasswordLabel), { target: { value: current } });
  fireEvent.change(screen.getByLabelText(AUTH_COPY.newPasswordLabel), { target: { value: next } });
}
function submit() {
  fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.changePasswordSubmit }));
}

describe("ChangePasswordForm", () => {
  it("labels both fields, with the right autocomplete hints", () => {
    render(<ChangePasswordForm />);
    expect(screen.getByLabelText(AUTH_COPY.currentPasswordLabel)).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByLabelText(AUTH_COPY.newPasswordLabel)).toHaveAttribute("autocomplete", "new-password");
  });

  it("shows client errors and does not call the action", () => {
    render(<ChangePasswordForm />);
    fill("", "short");
    submit();
    expect(screen.getByText(AUTH_COPY.currentPasswordRequired)).toBeInTheDocument();
    expect(screen.getByText(AUTH_COPY.passwordTooShort)).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("shows the server's error on the current password field", async () => {
    vi.mocked(changePassword).mockResolvedValue({
      status: "error",
      fieldErrors: { currentPassword: AUTH_COPY.currentPasswordWrong },
    });
    render(<ChangePasswordForm />);
    fill("wrong-password", "new-password-2");
    submit();
    expect(await screen.findByText(AUTH_COPY.currentPasswordWrong)).toBeInTheDocument();
    expect(screen.getByLabelText(AUTH_COPY.currentPasswordLabel)).toHaveAttribute("aria-invalid", "true");
  });

  it("toasts and clears both fields when the password was changed", async () => {
    vi.mocked(changePassword).mockResolvedValue({ status: "changed" });
    render(<ChangePasswordForm />);
    fill("old-password-1", "new-password-2");
    submit();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(SETTINGS_COPY.passwordChangedToast));
    await waitFor(() => expect(screen.getByLabelText(AUTH_COPY.currentPasswordLabel)).toHaveValue(""));
    expect(screen.getByLabelText(AUTH_COPY.newPasswordLabel)).toHaveValue("");
  });
});
