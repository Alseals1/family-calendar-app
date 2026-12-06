import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EVENT_COPY, REPEAT_COPY } from "@/lib/copy";
import { ScopeDialog } from "./scope-choice";

// T21 (#76): the scope choice for saving or deleting an occurrence of a series.

function show(over: Partial<Parameters<typeof ScopeDialog>[0]> = {}) {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(
    <ScopeDialog
      open
      title={REPEAT_COPY.editScopeTitle}
      options={["this", "following", "all"]}
      confirmLabel={EVENT_COPY.save}
      pending={false}
      onConfirm={onConfirm}
      onClose={onClose}
      {...over}
    />,
  );
  return { onConfirm, onClose };
}

describe("ScopeDialog", () => {
  it("is an in-app dialog with one radio per scope, This event selected first", () => {
    show();
    const dialog = screen.getByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
    expect(dialog).toBeVisible();
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.closest("label")?.textContent)).toEqual([
      REPEAT_COPY.scopes.this,
      REPEAT_COPY.scopes.following,
      REPEAT_COPY.scopes.all,
    ]);
    expect(screen.getByRole("radio", { name: REPEAT_COPY.scopes.this })).toBeChecked();
    expect(screen.getByRole("group", { name: REPEAT_COPY.editScopeTitle })).toBeInTheDocument();
  });

  it("selects the first offered scope when This event is not offered", () => {
    show({ options: ["following", "all"] });
    expect(screen.queryByRole("radio", { name: REPEAT_COPY.scopes.this })).toBeNull();
    expect(screen.getByRole("radio", { name: REPEAT_COPY.scopes.following })).toBeChecked();
  });

  it("confirms with the chosen scope", () => {
    const { onConfirm } = show();
    fireEvent.click(screen.getByRole("radio", { name: REPEAT_COPY.scopes.all }));
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.save }));
    expect(onConfirm).toHaveBeenCalledWith("all");
  });

  it("puts Cancel before the confirm button and closes on Cancel", () => {
    const { onClose, onConfirm } = show();
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons.indexOf(EVENT_COPY.cancel)).toBeLessThan(buttons.indexOf(EVENT_COPY.save));
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.cancel }));
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows the pending text and blocks a second confirm", () => {
    show({ pending: true, pendingLabel: EVENT_COPY.saving });
    expect(screen.getByRole("button", { name: EVENT_COPY.saving })).toBeDisabled();
  });
});
