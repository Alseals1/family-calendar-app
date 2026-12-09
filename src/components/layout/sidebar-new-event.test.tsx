import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY } from "@/lib/copy";
import { NewEventProvider, useRegisterNewEvent } from "./new-event-context";
import { SidebarNewEvent } from "./sidebar-new-event";

const pathname = vi.hoisted(() => ({ value: "/home" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

function Registrar({ handler }: { handler: () => void }) {
  useRegisterNewEvent(handler);
  return null;
}

function show(handler?: () => void) {
  return render(
    <NewEventProvider>
      <SidebarNewEvent />
      {handler ? <Registrar handler={handler} /> : null}
    </NewEventProvider>,
  );
}

const button = () => screen.queryByRole("button", { name: EVENT_COPY.newEventButton });

beforeEach(() => {
  pathname.value = "/home";
});

describe("SidebarNewEvent", () => {
  it("renders on /home", () => {
    show(vi.fn());
    expect(button()).toBeInTheDocument();
  });

  it.each(["/calendar", "/family", "/settings"])("renders nothing on %s", (path) => {
    pathname.value = path;
    show(vi.fn());
    expect(button()).toBeNull();
  });

  it("is disabled until a screen registers its handler", () => {
    show();
    expect(button()).toBeDisabled();
  });

  it("is enabled once a handler is registered, and calls it on press", () => {
    const handler = vi.fn();
    show(handler);
    expect(button()).toBeEnabled();
    fireEvent.click(button()!);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("calls the latest handler, not the first one", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = show(first);
    rerender(
      <NewEventProvider>
        <SidebarNewEvent />
        <Registrar handler={second} />
      </NewEventProvider>,
    );
    fireEvent.click(button()!);
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it("is disabled again when the screen that registered it goes away", () => {
    const { rerender } = show(vi.fn());
    rerender(
      <NewEventProvider>
        <SidebarNewEvent />
      </NewEventProvider>,
    );
    expect(button()).toBeDisabled();
  });
});
