import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HOME_COPY } from "@/lib/copy";
import { NowLine } from "./now-line";

describe("NowLine", () => {
  it("is a named separator with the time in mono figures", () => {
    render(<NowLine time="2:00 PM" />);
    const line = screen.getByRole("separator", { name: HOME_COPY.nowLine("2:00 PM") });
    expect(line).toHaveTextContent("2:00 PM");
    expect(screen.getByText("2:00 PM")).toHaveClass("mono-figures");
  });
});
