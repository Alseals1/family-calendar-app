import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readableTextColor } from "@/lib/colors/contrast";
import { CALENDAR_COPY } from "@/lib/copy";
import type { AssignableMember } from "@/lib/events/members";
import { MemberFilter } from "./member-filter";

const MIA_COLOR = "#16a34a";
const members: AssignableMember[] = [
  { id: "m-pat", user_id: "u-pat", member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-sam", user_id: "u-sam", member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: MIA_COLOR },
];

describe("MemberFilter", () => {
  it("has a group named Show events for with one checkbox per member", () => {
    render(<MemberFilter members={members} value={[]} onChange={() => {}} />);
    expect(screen.getByRole("group", { name: CALENDAR_COPY.memberFilterLabel })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").map((c) => c.closest("label")?.textContent)).toEqual(["Pat", "Sam", "Mia"]);
    expect(screen.getByRole("checkbox", { name: "Mia" })).toBeInTheDocument();
  });

  it("lets the chip row shrink and scroll, and leaves room for the focus ring", () => {
    render(<MemberFilter members={members} value={[]} onChange={() => {}} />);
    const fieldset = screen.getByRole("group", { name: CALENDAR_COPY.memberFilterLabel });
    // A fieldset defaults to min-inline-size: min-content, which stops the row scrolling on a phone.
    expect(fieldset).toHaveClass("min-w-0");
    const row = screen.getByRole("checkbox", { name: "Mia" }).closest("label")?.parentElement as HTMLElement;
    expect(row).toHaveClass("overflow-x-auto");
    // overflow-x-auto clips on y as well, so the row needs padding for the chip focus ring.
    expect(row.className).toMatch(/(^|\s)p-1(\s|$)/);
  });

  it("checks the members in value", () => {
    render(<MemberFilter members={members} value={["m-mia"]} onChange={() => {}} />);
    expect(screen.getByRole("checkbox", { name: "Mia" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Pat" })).not.toBeChecked();
  });

  it("fills a selected chip with the member's color and shows a check icon", () => {
    render(<MemberFilter members={members} value={["m-mia"]} onChange={() => {}} />);
    const mia = screen.getByRole("checkbox", { name: "Mia" }).closest("label") as HTMLElement;
    expect(mia).toHaveStyle({ backgroundColor: MIA_COLOR, color: readableTextColor(MIA_COLOR) });
    expect(mia.querySelector("svg")).not.toBeNull();
    const pat = screen.getByRole("checkbox", { name: "Pat" }).closest("label") as HTMLElement;
    expect(pat.querySelector("svg")).toBeNull();
  });

  it("adds and removes a member through onChange", () => {
    const onChange = vi.fn();
    const { rerender } = render(<MemberFilter members={members} value={["m-pat"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Mia" }));
    expect(onChange).toHaveBeenLastCalledWith(["m-pat", "m-mia"]);
    rerender(<MemberFilter members={members} value={["m-pat", "m-mia"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Pat" }));
    expect(onChange).toHaveBeenLastCalledWith(["m-mia"]);
  });

  it("shows Show everyone only while a selection exists, and it clears the selection", () => {
    const onChange = vi.fn();
    const { rerender } = render(<MemberFilter members={members} value={[]} onChange={onChange} />);
    expect(screen.queryByRole("button", { name: CALENDAR_COPY.showEveryone })).toBeNull();
    rerender(<MemberFilter members={members} value={["m-mia"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: CALENDAR_COPY.showEveryone }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("renders nothing with fewer than 2 members", () => {
    const { container, rerender } = render(<MemberFilter members={members.slice(0, 1)} value={[]} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<MemberFilter members={[]} value={[]} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
