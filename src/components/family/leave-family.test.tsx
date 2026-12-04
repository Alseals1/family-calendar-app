import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveFamily } from "@/lib/family/actions";
import { FAMILY_COPY } from "@/lib/copy";
import { LeaveFamily } from "./leave-family";

vi.mock("@/lib/family/actions", () => ({ leaveFamily: vi.fn() }));

beforeEach(() => {
  vi.mocked(leaveFamily).mockReset().mockResolvedValue({ ok: false, error: "Something went wrong. Try again." });
});

function openConfirm() {
  fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.leaveFamily }));
}

describe("LeaveFamily: every adult can leave", () => {
  it("shows Leave family and asks nothing until it is pressed", () => {
    render(<LeaveFamily viewerIsOwner={false} adultCount={2} />);
    expect(screen.getByRole("button", { name: FAMILY_COPY.leaveFamily })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FAMILY_COPY.confirmLeave })).not.toBeInTheDocument();
  });

  it("Cancel closes the confirm without leaving", () => {
    render(<LeaveFamily viewerIsOwner={false} adultCount={2} />);
    openConfirm();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(screen.getByRole("button", { name: FAMILY_COPY.leaveFamily })).toBeInTheDocument();
    expect(leaveFamily).not.toHaveBeenCalled();
  });
});

describe("LeaveFamily: the confirm says which case applies (D-15)", () => {
  it("member: a non-owner leaves; private and shared events go; family events stay", () => {
    render(<LeaveFamily viewerIsOwner={false} adultCount={2} otherAdultName="Alex" />);
    openConfirm();
    expect(screen.getByText(FAMILY_COPY.leaveConfirm.member)).toBeInTheDocument();
    expect(screen.queryByText(/becomes the family owner/)).not.toBeInTheDocument();
    expect(screen.queryByText(FAMILY_COPY.leaveConfirm.last)).not.toBeInTheDocument();
  });

  it("handover: the owner leaves and the other adult is named as the new owner", () => {
    render(<LeaveFamily viewerIsOwner adultCount={2} otherAdultName="Sam" />);
    openConfirm();
    expect(screen.getByText(FAMILY_COPY.leaveConfirm.handover("Sam"))).toBeInTheDocument();
    expect(screen.getByText(/Sam becomes the family owner/)).toBeInTheDocument();
    expect(screen.queryByText(FAMILY_COPY.leaveConfirm.last)).not.toBeInTheDocument();
  });

  it("last: the family is deleted for good, children's profiles and photos and family events included", () => {
    render(<LeaveFamily viewerIsOwner adultCount={1} />);
    openConfirm();
    const text = screen.getByText(FAMILY_COPY.leaveConfirm.last);
    expect(text).toBeInTheDocument();
    expect(text.textContent).toMatch(/children's profiles and photos/);
    expect(text.textContent).toMatch(/family events/);
    expect(text.textContent).toMatch(/cannot be undone/);
    expect(screen.queryByText(/becomes the family owner/)).not.toBeInTheDocument();
  });

  it("the three variants are different texts", () => {
    const { member, last } = FAMILY_COPY.leaveConfirm;
    expect(new Set([member, FAMILY_COPY.leaveConfirm.handover("Sam"), last]).size).toBe(3);
  });
});

describe("LeaveFamily: confirming", () => {
  it("calls leaveFamily once, only after the confirm", () => {
    vi.mocked(leaveFamily).mockImplementation(() => new Promise(() => {}));
    render(<LeaveFamily viewerIsOwner={false} adultCount={2} />);
    openConfirm();
    expect(leaveFamily).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.confirmLeave }));
    expect(leaveFamily).toHaveBeenCalledTimes(1);
  });

  it.each([
    [false, 2, "member"],
    [true, 2, "handover"],
    [true, 1, "last"],
  ] as const)("tells the action which case it confirmed (owner %s, %s adults: %s)", (owner, count, expected) => {
    vi.mocked(leaveFamily).mockImplementation(() => new Promise(() => {}));
    render(<LeaveFamily viewerIsOwner={owner} adultCount={count} otherAdultName="Sam" />);
    openConfirm();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.confirmLeave }));
    expect(leaveFamily).toHaveBeenCalledWith(expected);
  });

  it("shows the message when leaving fails, and keeps the page", async () => {
    render(<LeaveFamily viewerIsOwner={false} adultCount={2} />);
    openConfirm();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.confirmLeave }));
    expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument();
  });
});
