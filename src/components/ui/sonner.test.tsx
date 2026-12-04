import { act, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { beforeAll, describe, expect, it } from "vitest";
import { Toaster } from "./sonner";

beforeAll(() => {
  // jsdom has no matchMedia; sonner reads it for the theme and for mobile layout.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

describe("Toaster", () => {
  it("shows a toast raised from anywhere", async () => {
    render(<Toaster />);
    act(() => {
      toast("Saved");
    });
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });
});
