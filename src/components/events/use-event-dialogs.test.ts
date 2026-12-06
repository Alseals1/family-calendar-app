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
    expect(result.current.state).toEqual({ kind: "details", eventKey: "e1" });
    act(() => result.current.openEdit("e1"));
    expect(result.current.state).toEqual({ kind: "edit", eventKey: "e1" });
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "details", eventKey: "e1" });
    act(() => result.current.openDelete("e1"));
    expect(result.current.state).toEqual({ kind: "delete", eventKey: "e1" });
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "details", eventKey: "e1" });
    act(() => result.current.close());
    expect(result.current.state).toEqual({ kind: "closed" });
  });

  it("backToDetails from create just closes", () => {
    const { result } = renderHook(() => useEventDialogs());
    act(() => result.current.openCreate());
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "closed" });
  });

  it("opens create with a date, or without one", () => {
    const { result } = renderHook(() => useEventDialogs());
    act(() => result.current.openCreate("2026-11-20"));
    expect(result.current.state).toEqual({ kind: "create", date: "2026-11-20" });
    act(() => result.current.openCreate());
    expect(result.current.state).toEqual({ kind: "create" });
  });

  it("opens a day list, goes to an event's details from it, and closes from there", () => {
    const { result } = renderHook(() => useEventDialogs());
    act(() => result.current.openDay("2026-11-20"));
    expect(result.current.state).toEqual({ kind: "day", date: "2026-11-20" });
    act(() => result.current.backToDetails());
    expect(result.current.state).toEqual({ kind: "closed" });
    act(() => result.current.openDay("2026-11-20"));
    act(() => result.current.openDetails("e1"));
    expect(result.current.state).toEqual({ kind: "details", eventKey: "e1" });
  });
});
