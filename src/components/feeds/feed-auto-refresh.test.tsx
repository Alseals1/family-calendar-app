import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/feeds/actions", () => ({ refreshStaleFeedsAction: vi.fn() }));

import { refreshStaleFeedsAction } from "@/lib/feeds/actions";
import { FeedAutoRefresh } from "./feed-auto-refresh";

beforeEach(() => {
  refresh.mockClear();
  vi.mocked(refreshStaleFeedsAction).mockReset();
});

describe("FeedAutoRefresh (D-31)", () => {
  it("asks once per mount, with the browser's zone, and refreshes the page when something changed", async () => {
    vi.mocked(refreshStaleFeedsAction).mockResolvedValue({ changed: true });
    const view = render(<FeedAutoRefresh />);
    await act(async () => {});
    view.rerender(<FeedAutoRefresh />);
    await act(async () => {});
    expect(refreshStaleFeedsAction).toHaveBeenCalledTimes(1);
    expect(refreshStaleFeedsAction).toHaveBeenCalledWith(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves the page alone when nothing changed, and renders nothing", async () => {
    vi.mocked(refreshStaleFeedsAction).mockResolvedValue({ changed: false });
    const { container } = render(<FeedAutoRefresh />);
    await act(async () => {});
    expect(refresh).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it("never lets a failure reach the page", async () => {
    vi.mocked(refreshStaleFeedsAction).mockRejectedValue(new Error("network"));
    render(<FeedAutoRefresh />);
    await act(async () => {});
    expect(refresh).not.toHaveBeenCalled();
  });
});
