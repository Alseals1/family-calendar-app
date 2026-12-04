import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { readableTextColor } from "@/lib/colors/contrast";
import { MemberAvatar } from "./member-avatar";

describe("MemberAvatar", () => {
  it("shows the photo when there is one", () => {
    const { container } = render(
      <MemberAvatar name="Mia" color="#16a34a" avatarUrl="https://example.test/signed/mia.png" />,
    );
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://example.test/signed/mia.png");
    expect(screen.queryByText("M")).not.toBeInTheDocument();
  });

  it("shows initials on the member color when there is no photo", () => {
    const { container } = render(<MemberAvatar name="Mia Rose" color="#16a34a" avatarUrl={null} />);
    expect(container.querySelector("img")).toBeNull();
    const initialsEl = screen.getByText("MR");
    expect(initialsEl).toBeInTheDocument();
    const box = initialsEl.closest("[data-avatar]") as HTMLElement;
    expect(box.style.backgroundColor).toBe("rgb(22, 163, 74)");
    expect(box.style.color).toBe(readableTextColor("#16a34a") === "#ffffff" ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)");
  });

  it("is hidden from screen readers: the name is next to it", () => {
    const { container } = render(<MemberAvatar name="Mia" color="#16a34a" avatarUrl={null} />);
    expect(container.querySelector("[data-avatar]")).toHaveAttribute("aria-hidden", "true");
  });
});
