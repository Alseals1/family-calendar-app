import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HOME_COPY } from "@/lib/copy";
import type { ChildView, MemberView } from "@/lib/family/queries";
import { MembersRow } from "./members-row";

const adults: MemberView[] = [
  { id: "m1", name: "Pat Example", color: "#2563eb", isOwner: true, isMe: true, avatarUrl: null },
  { id: "m2", name: "Sam Example", color: "#dc2626", isOwner: false, isMe: false, avatarUrl: null },
];
const kids: ChildView[] = [{ id: "c1", name: "Mia", color: "#16a34a", avatarUrl: "https://example.test/signed/mia.png" }];

describe("MembersRow", () => {
  it("lists the adults, then the children, each by name", () => {
    render(<MembersRow adults={adults} children={kids} />);
    const section = screen.getByRole("region", { name: HOME_COPY.membersHeading });
    const items = within(section).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Pat Example"),
      expect.stringContaining("Sam Example"),
      expect.stringContaining("Mia"),
    ]);
  });

  it("draws each avatar as decoration, with the name written beside it", () => {
    const { container } = render(<MembersRow adults={adults} children={kids} />);
    const avatars = container.querySelectorAll("[data-avatar]");
    expect(avatars).toHaveLength(3);
    avatars.forEach((a) => expect(a).toHaveAttribute("aria-hidden", "true"));
    expect(screen.getByText("Mia")).toBeVisible();
  });
});
