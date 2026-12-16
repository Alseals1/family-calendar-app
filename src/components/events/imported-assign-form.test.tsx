import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY, FEED_COPY } from "@/lib/copy";
import type { AssignableMember } from "@/lib/events/members";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/events/actions", () => ({ setImportedEventAssignmentsAction: vi.fn() }));

import { toast } from "sonner";
import { setImportedEventAssignmentsAction } from "@/lib/events/actions";
import { ImportedAssignForm } from "./imported-assign-form";

const ID = "11111111-1111-4111-8111-111111111111";
const members: AssignableMember[] = [
  { id: "m-pat", user_id: "u", member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#16a34a" },
];

beforeEach(() => {
  vi.mocked(setImportedEventAssignmentsAction).mockReset();
  vi.mocked(toast.success).mockClear();
});

describe("ImportedAssignForm (T23, D-34)", () => {
  it("saves the chosen members for every date of the event", async () => {
    vi.mocked(setImportedEventAssignmentsAction).mockResolvedValue({ status: "ok", id: ID });
    render(<ImportedAssignForm eventId={ID} members={members} value={["m-mia"]} />);
    expect(screen.getByText(FEED_COPY.assignHint)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Pat" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.assignSave }));
    });
    expect(setImportedEventAssignmentsAction).toHaveBeenCalledWith(ID, ["m-mia", "m-pat"]);
    expect(toast.success).toHaveBeenCalledWith(FEED_COPY.assignedToast);
  });

  it("shows a refusal as an icon and text", async () => {
    vi.mocked(setImportedEventAssignmentsAction).mockResolvedValue({
      status: "error",
      formError: EVENT_COPY.assignmentsFailed,
    });
    render(<ImportedAssignForm eventId={ID} members={members} value={[]} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.assignSave }));
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(EVENT_COPY.assignmentsFailed);
    expect(alert.querySelector("svg.lucide-triangle-alert")).not.toBeNull();
  });
});
