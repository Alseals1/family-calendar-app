import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readableTextColor } from "@/lib/colors/contrast";
import { EVENT_COPY } from "@/lib/copy";
import type { AssignableMember } from "@/lib/events/members";
import { MemberChips } from "./member-chips";

const MIA_COLOR = "#16a34a";
const members: AssignableMember[] = [
  { id: "m-pat", user_id: "u-pat", member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: MIA_COLOR },
];

describe("MemberChips", () => {
  it("lists every member as a checkbox in a group named Assigned to", () => {
    render(<MemberChips members={members} value={[]} onChange={() => {}} />);
    expect(screen.getByRole("group", { name: EVENT_COPY.membersLabel })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").map((c) => c.closest("label")?.textContent)).toEqual(["Pat", "Mia"]);
  });

  it("checks the selected members and fills their chip with their color", () => {
    render(<MemberChips members={members} value={["m-mia"]} onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "Mia" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Pat" })).not.toBeChecked();
    const chip = screen.getByRole("checkbox", { name: "Mia" }).closest("label");
    expect(chip).toHaveStyle({ backgroundColor: MIA_COLOR, color: readableTextColor(MIA_COLOR) });
  });

  it("shows a check icon on a chosen chip only, so the state does not rely on color alone", () => {
    render(<MemberChips members={members} value={["m-mia"]} onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "Mia" }).closest("label")?.querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("checkbox", { name: "Pat" }).closest("label")?.querySelector("svg")).toBeNull();
  });

  it("adds and removes a member through onChange", () => {
    const onChange = vi.fn();
    const { rerender } = render(<MemberChips members={members} value={["m-pat"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Mia" }));
    expect(onChange).toHaveBeenLastCalledWith(["m-pat", "m-mia"]);
    rerender(<MemberChips members={members} value={["m-pat", "m-mia"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pat" }));
    expect(onChange).toHaveBeenLastCalledWith(["m-mia"]);
  });

  it("renders nothing when there are no members", () => {
    const { container } = render(<MemberChips members={[]} value={[]} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
