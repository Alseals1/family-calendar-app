import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { FeedAutoRefresh } from "./feed-auto-refresh";

const fetchMock = vi.fn();

beforeEach(() => {
  refresh.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FeedAutoRefresh (D-31)", () => {
  // A plain request, not a server action: Next runs actions one at a time, so a slow feed would
  // hold up the user's next save (F3, #78).
  it("asks once per mount, with the browser's zone, and refreshes the page when something changed", async () => {
    fetchMock.mockResolvedValue(Response.json({ changed: true }));
    const view = render(<FeedAutoRefresh />);
    await act(async () => {});
    view.rerender(<FeedAutoRefresh />);
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/feeds/refresh-stale");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone when nothing changed, and renders nothing", async () => {
    fetchMock.mockResolvedValue(Response.json({ changed: false }));
    const { container } = render(<FeedAutoRefresh />);
    await act(async () => {});
    expect(refresh).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ["a network error", () => Promise.reject(new Error("network"))],
    ["a refused request", () => Promise.resolve(Response.json({ changed: true }, { status: 403 }))],
    ["a sign-in page", () => Promise.resolve(new Response("<!doctype html>"))],
  ])("never lets %s reach the page", async (_, answer) => {
    fetchMock.mockImplementation(answer);
    render(<FeedAutoRefresh />);
    await act(async () => {});
    expect(refresh).not.toHaveBeenCalled();
  });
});
