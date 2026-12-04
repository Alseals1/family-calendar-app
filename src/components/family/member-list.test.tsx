import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FAMILY_COPY } from "@/lib/copy";
import { MemberList } from "./member-list";

const members = [
  { id: "1", name: "Alex", color: "#2563eb", isOwner: true, avatarUrl: null },
  { id: "2", name: "Sam Rose", color: "#16a34a", isOwner: false, avatarUrl: "https://example.test/sam.png" },
];

describe("MemberList", () => {
  it("lists every adult", () => {
    render(<MemberList members={members} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("labels only the owner", () => {
    render(<MemberList members={members} />);
    const [alex, sam] = screen.getAllByRole("listitem");
    expect(within(alex).getByText(FAMILY_COPY.ownerLabel)).toBeInTheDocument();
    expect(within(sam).queryByText(FAMILY_COPY.ownerLabel)).not.toBeInTheDocument();
  });

  it("shows initials on the color for an adult with no photo, and the photo when there is one (MEM-4)", () => {
    const { container } = render(<MemberList members={members} />);
    const [alex, sam] = screen.getAllByRole("listitem");
    expect(within(alex).getByText("A")).toBeInTheDocument();
    expect(alex.querySelector("img")).toBeNull();
    expect(sam.querySelector("img")).toHaveAttribute("src", "https://example.test/sam.png");
    expect(container.querySelectorAll("img")).toHaveLength(1);
  });
});
