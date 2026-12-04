import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { INVITE_COPY } from "@/lib/copy";
import { InviteLinkProvider, useInviteLink } from "./invite-link-context";

vi.mock("sonner", () => ({ toast: { success: vi.fn(() => "toast-1"), dismiss: vi.fn() } }));

const wrapper = ({ children }: { children: ReactNode }) => <InviteLinkProvider>{children}</InviteLinkProvider>;
const SAM = { invitePath: "/invite/abc", email: "sam@example.test" };

beforeEach(() => {
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.dismiss).mockClear();
});

describe("useInviteLink", () => {
  it("throws outside the provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useInviteLink())).toThrow("useInviteLink must be used inside InviteLinkProvider");
    spy.mockRestore();
  });

  it("starts with no link", () => {
    const { result } = renderHook(() => useInviteLink(), { wrapper });
    expect(result.current.link).toBeNull();
  });

  it("show toasts once and exposes the link", () => {
    const { result } = renderHook(() => useInviteLink(), { wrapper });
    act(() => result.current.show(SAM));
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith(INVITE_COPY.sentToast);
    expect(result.current.link).toMatchObject({ ...SAM, toastId: "toast-1" });
  });

  it("revoked for the same email clears the link and dismisses its toast", () => {
    const { result } = renderHook(() => useInviteLink(), { wrapper });
    act(() => result.current.show(SAM));
    act(() => result.current.revoked("sam@example.test"));
    expect(result.current.link).toBeNull();
    expect(toast.dismiss).toHaveBeenCalledWith("toast-1");
  });

  it("revoked right after show in the same tick still sees the new link", () => {
    const { result } = renderHook(() => useInviteLink(), { wrapper });
    act(() => {
      result.current.show(SAM);
      result.current.revoked("sam@example.test");
    });
    expect(result.current.link).toBeNull();
    expect(toast.dismiss).toHaveBeenCalledWith("toast-1");
  });

  it("revoked for another email keeps the link and does not dismiss", () => {
    const { result } = renderHook(() => useInviteLink(), { wrapper });
    act(() => result.current.show(SAM));
    act(() => result.current.revoked("riley@example.test"));
    expect(result.current.link).toMatchObject(SAM);
    expect(toast.dismiss).not.toHaveBeenCalled();
  });

  it("hide clears the link without dismissing the toast", () => {
    const { result } = renderHook(() => useInviteLink(), { wrapper });
    act(() => result.current.show(SAM));
    act(() => result.current.hide());
    expect(result.current.link).toBeNull();
    expect(toast.dismiss).not.toHaveBeenCalled();
  });
});
