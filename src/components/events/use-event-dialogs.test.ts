import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useEventDialogs } from "./use-event-dialogs";

describe("useEventDialogs", () => {
  it("starts closed", () => {
    const { result } = renderHook(() => useEventDialogs());
    expect(result.current.state).toEqual({ kind: "closed" });
  });

  it("opens create, details, edit and delete, and goes back to the details", () => {
    const { result } = renderHook(() => useEventDialogs());
    act(() => result.current.openCreate());
    expect(result.current.state).toEqual({ kind: "create" });
    act(() => result.current.openDetails("e1"));
    expect(result.current.state).toEqual({ kind: "details", eventId: "e1" });
    act(() => result.current.openEdit("e1"));
    expect(result.current.state).toEqual({ kind: "edit", eventId: "e1" });
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "details", eventId: "e1" });
    act(() => result.current.openDelete("e1"));
    expect(result.current.state).toEqual({ kind: "delete", eventId: "e1" });
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "details", eventId: "e1" });
    act(() => result.current.close());
    expect(result.current.state).toEqual({ kind: "closed" });
  });

  it("backToDetails from create just closes", () => {
    const { result } = renderHook(() => useEventDialogs());
    act(() => result.current.openCreate());
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "closed" });
  });
});
