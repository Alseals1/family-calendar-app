import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ResponsiveDialog } from "./responsive-dialog";

describe("ResponsiveDialog", () => {
  it("shows its title and content when open, labelled by the title", () => {
    render(
      <ResponsiveDialog open onClose={() => {}} title="New event">
        <p>Body text</p>
      </ResponsiveDialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "New event" });
    expect(dialog).toBeVisible();
    expect(screen.getByText("Body text")).toBeInTheDocument();
  });

  it("renders no content while closed", () => {
    render(
      <ResponsiveDialog open={false} onClose={() => {}} title="New event">
        <p>Body text</p>
      </ResponsiveDialog>,
    );
    expect(screen.queryByText("Body text")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens and closes the native dialog as `open` changes", () => {
    const { rerender } = render(
      <ResponsiveDialog open={false} onClose={() => {}} title="T">
        <p>x</p>
      </ResponsiveDialog>,
    );
    rerender(
      <ResponsiveDialog open onClose={() => {}} title="T">
        <p>x</p>
      </ResponsiveDialog>,
    );
    expect(screen.getByRole("dialog")).toHaveAttribute("open");
    rerender(
      <ResponsiveDialog open={false} onClose={() => {}} title="T">
        <p>x</p>
      </ResponsiveDialog>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("calls onClose on Esc (the cancel event) and keeps the close in React's hands", () => {
    const onClose = vi.fn();
    render(
      <ResponsiveDialog open onClose={onClose} title="T">
        <p>x</p>
      </ResponsiveDialog>,
    );
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(screen.getByRole("dialog"), cancel);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancel.defaultPrevented).toBe(true);
  });

  it("calls onClose on a click on the backdrop but not on the content", () => {
    const onClose = vi.fn();
    render(
      <ResponsiveDialog open onClose={onClose} title="T">
        <button type="button">Inside</button>
      </ResponsiveDialog>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Inside" }));
    expect(onClose).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when a press starts in the content and the release lands on the backdrop (a drag-select)", () => {
    const onClose = vi.fn();
    render(
      <ResponsiveDialog open onClose={onClose} title="T">
        <input aria-label="Title" />
      </ResponsiveDialog>,
    );
    const dialog = screen.getByRole("dialog");
    // The browser sends the click to the common ancestor of the press and the release: the dialog itself.
    fireEvent.mouseDown(screen.getByLabelText("Title"));
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("forgets a drag-select press, so the next real click on the backdrop still closes", () => {
    const onClose = vi.fn();
    render(
      <ResponsiveDialog open onClose={onClose} title="T">
        <input aria-label="Title" />
      </ResponsiveDialog>,
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseDown(screen.getByLabelText("Title"));
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close on a click in the dialog's own padding: content fills the whole element", () => {
    const onClose = vi.fn();
    render(
      <ResponsiveDialog open onClose={onClose} title="T">
        <button type="button">Inside</button>
      </ResponsiveDialog>,
    );
    const dialog = screen.getByRole("dialog");
    // The padding lives on the content wrapper, so the element has none of its own to click.
    expect(dialog.className).not.toMatch(/(^|\s)(sm:)?p[xytblr]?-[1-9]/);
    const wrapper = dialog.firstElementChild as HTMLElement;
    expect(wrapper.className).toMatch(/(^|\s)p-4(\s|$)/);
    expect(wrapper.className).toMatch(/sm:p-6/);
    fireEvent.click(wrapper);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("renders the footer and the description", () => {
    render(
      <ResponsiveDialog open onClose={() => {}} title="T" description="Some help" footer={<button type="button">Go</button>}>
        <p>x</p>
      </ResponsiveDialog>,
    );
    expect(screen.getByText("Some help")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
  });
});
