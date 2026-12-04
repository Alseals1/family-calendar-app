import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FAMILY_COPY } from "@/lib/copy";
import { MemberList } from "./member-list";

vi.mock("@/lib/family/actions", () => ({ removeAdult: vi.fn(), updateMyColor: vi.fn() }));

const members = [
  { id: "1", name: "Alex", color: "#2563eb", isOwner: true, isMe: true, avatarUrl: null },
  { id: "2", name: "Sam Rose", color: "#16a34a", isOwner: false, isMe: false, avatarUrl: "https://example.test/sam.png" },
];

describe("MemberList", () => {
  it("lists every adult", () => {
    render(<MemberList members={members} viewerIsOwner />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("labels only the owner", () => {
    render(<MemberList members={members} viewerIsOwner />);
    const [alex, sam] = screen.getAllByRole("listitem");
    expect(within(alex).getByText(FAMILY_COPY.ownerLabel)).toBeInTheDocument();
    expect(within(sam).queryByText(FAMILY_COPY.ownerLabel)).not.toBeInTheDocument();
  });

  it("shows initials on the color for an adult with no photo, and the photo when there is one (MEM-4)", () => {
    const { container } = render(<MemberList members={members} viewerIsOwner />);
    const [alex, sam] = screen.getAllByRole("listitem");
    expect(within(alex).getByText("A")).toBeInTheDocument();
    expect(alex.querySelector("img")).toBeNull();
    expect(sam.querySelector("img")).toHaveAttribute("src", "https://example.test/sam.png");
    expect(container.querySelectorAll("img")).toHaveLength(1);
  });

  it("the owner sees Remove on the other adult only", () => {
    render(<MemberList members={members} viewerIsOwner />);
    const [alex, sam] = screen.getAllByRole("listitem");
    expect(within(alex).queryByRole("button", { name: FAMILY_COPY.removeAdult })).not.toBeInTheDocument();
    expect(within(sam).getByRole("button", { name: FAMILY_COPY.removeAdult })).toBeInTheDocument();
  });

  it("a non-owner sees no Remove anywhere", () => {
    const asSam = [
      { ...members[0], isMe: false },
      { ...members[1], isMe: true },
    ];
    render(<MemberList members={asSam} viewerIsOwner={false} />);
    expect(screen.queryByRole("button", { name: FAMILY_COPY.removeAdult })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: FAMILY_COPY.changeColor })).toHaveLength(1);
  });
});
