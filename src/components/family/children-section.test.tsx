import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { deleteChild } from "@/lib/family/actions";
import { FAMILY_COPY } from "@/lib/copy";
import { ChildrenSection } from "./children-section";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ storage: { from: () => ({}) } }) }));
vi.mock("@/lib/family/actions", () => ({
  createChild: vi.fn(async () => ({ ok: true })),
  updateChild: vi.fn(async () => ({ ok: true })),
  deleteChild: vi.fn(async () => ({ ok: true })),
}));

const FAMILY = "00000000-0000-4000-8000-0000000000f1";
const kids = [
  { id: "00000000-0000-4000-8000-000000000001", name: "Mia", color: "#16a34a", avatarUrl: null },
  { id: "00000000-0000-4000-8000-000000000002", name: "Leo", color: "#ea580c", avatarUrl: "https://example.test/leo.png" },
];

beforeEach(() => {
  vi.mocked(deleteChild).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(toast.success).mockClear();
});

function row(name: string) {
  return screen.getByRole("listitem", { name });
}

describe("ChildrenSection", () => {
  it("lists each child under a Children heading, with photo or initials", () => {
    const { container } = render(<ChildrenSection familyId={FAMILY} childProfiles={kids} />);
    expect(screen.getByRole("heading", { name: FAMILY_COPY.childrenHeading })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(within(row("Mia")).getByText("M")).toBeInTheDocument();
    expect(container.querySelector("img")).toHaveAttribute("src", "https://example.test/leo.png");
  });

  it("says so when there are no children", () => {
    render(<ChildrenSection familyId={FAMILY} childProfiles={[]} />);
    expect(screen.getByText(FAMILY_COPY.childrenEmpty)).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("shows the add form from the Add button, and Cancel hides it", () => {
    render(<ChildrenSection familyId={FAMILY} childProfiles={kids} />);
    expect(screen.queryByLabelText(FAMILY_COPY.childNameLabel)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.addChild }));
    expect(screen.getByLabelText(FAMILY_COPY.childNameLabel)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(screen.queryByLabelText(FAMILY_COPY.childNameLabel)).not.toBeInTheDocument();
  });

  it("opens an inline edit form with the child's name", () => {
    render(<ChildrenSection familyId={FAMILY} childProfiles={kids} />);
    fireEvent.click(within(row("Mia")).getByRole("button", { name: FAMILY_COPY.editChild }));
    expect(within(row("Mia")).getByLabelText(FAMILY_COPY.childNameLabel)).toHaveValue("Mia");
  });

  it("asks to confirm before deleting, and Cancel puts the row back", () => {
    render(<ChildrenSection familyId={FAMILY} childProfiles={kids} />);
    const leo = row("Leo");
    fireEvent.click(within(leo).getByRole("button", { name: FAMILY_COPY.deleteChild }));
    expect(within(leo).getByText(FAMILY_COPY.deleteChildPrompt)).toBeInTheDocument();
    fireEvent.click(within(leo).getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(within(leo).getByRole("button", { name: FAMILY_COPY.deleteChild })).toBeInTheDocument();
    expect(deleteChild).not.toHaveBeenCalled();
  });

  it("deletes the child after the confirm, and removes the row", async () => {
    render(<ChildrenSection familyId={FAMILY} childProfiles={kids} />);
    const leo = row("Leo");
    fireEvent.click(within(leo).getByRole("button", { name: FAMILY_COPY.deleteChild }));
    fireEvent.click(within(leo).getByRole("button", { name: FAMILY_COPY.confirmDelete }));
    await waitFor(() => expect(deleteChild).toHaveBeenCalledWith(kids[1].id));
    await waitFor(() => expect(screen.queryByRole("listitem", { name: "Leo" })).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith(FAMILY_COPY.childDeletedToast);
  });

  it("keeps the row and says so when the delete fails", async () => {
    vi.mocked(deleteChild).mockResolvedValue({ ok: false });
    render(<ChildrenSection familyId={FAMILY} childProfiles={kids} />);
    const leo = row("Leo");
    fireEvent.click(within(leo).getByRole("button", { name: FAMILY_COPY.deleteChild }));
    fireEvent.click(within(leo).getByRole("button", { name: FAMILY_COPY.confirmDelete }));
    expect(await within(leo).findByText(FAMILY_COPY.childDeleteFailed)).toBeInTheDocument();
  });
});
