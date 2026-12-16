import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEED_COPY } from "@/lib/copy";
import type { FeedSummary } from "@/lib/feeds/queries";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/feeds/actions", () => ({
  refreshFeedAction: vi.fn(),
  renameFeedAction: vi.fn(),
  removeFeedAction: vi.fn(),
}));

import { refreshFeedAction, removeFeedAction } from "@/lib/feeds/actions";
import { FeedListItem } from "./feed-list-item";

const feed: FeedSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Example School",
  createdBy: "user-me",
  addedByName: "Pat",
  lastRefreshedAt: "2026-12-16T15:00:00.000Z",
  lastError: null,
  eventCount: 12,
};

beforeEach(() => {
  vi.mocked(refreshFeedAction).mockReset();
  vi.mocked(removeFeedAction).mockReset();
});

describe("FeedListItem", () => {
  it("shows every adult the name, who added it and when it was last refreshed", () => {
    render(<FeedListItem feed={feed} isMine={false} />);
    expect(screen.getByText("Example School")).toBeInTheDocument();
    expect(screen.getByText(FEED_COPY.addedBy("Pat"))).toBeInTheDocument();
    expect(screen.getByText(/^Last refreshed /)).toBeInTheDocument();
  });

  it("gives the other adult no controls and no URL", () => {
    const { container } = render(<FeedListItem feed={feed} isMine={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/https?:|webcal:/);
  });

  it("gives the subscriber Refresh now, Rename and Remove", () => {
    render(<FeedListItem feed={feed} isMine />);
    expect(screen.getByRole("button", { name: FEED_COPY.refreshNow })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FEED_COPY.renameLabel("Example School") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FEED_COPY.removeLabel("Example School") })).toBeInTheDocument();
  });

  it("shows the last error as an icon and text", () => {
    render(<FeedListItem feed={{ ...feed, lastError: "timeout" }} isMine={false} />);
    const line = screen.getByText(FEED_COPY.errors.timeout);
    expect(line.parentElement?.querySelector("svg.lucide-triangle-alert")).not.toBeNull();
  });

  it("says when a feed was never refreshed", () => {
    render(<FeedListItem feed={{ ...feed, lastRefreshedAt: null }} isMine={false} />);
    expect(screen.getByText(FEED_COPY.neverRefreshed)).toBeInTheDocument();
  });

  it("announces the result of Refresh now", async () => {
    vi.mocked(refreshFeedAction).mockResolvedValue({ status: "error", formError: FEED_COPY.tooSoon(4) });
    render(<FeedListItem feed={feed} isMine />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.refreshNow }));
    });
    expect(refreshFeedAction).toHaveBeenCalledWith(feed.id, expect.any(String));
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(FEED_COPY.tooSoon(4));
  });

  it("removes only after the in-app confirm", async () => {
    vi.mocked(removeFeedAction).mockResolvedValue({ status: "ok", id: feed.id, changed: 0 });
    render(<FeedListItem feed={feed} isMine />);
    fireEvent.click(screen.getByRole("button", { name: FEED_COPY.removeLabel("Example School") }));
    expect(removeFeedAction).not.toHaveBeenCalled();
    expect(screen.getByText(FEED_COPY.removeConfirmBody("Example School"))).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.removeConfirm }));
    });
    expect(removeFeedAction).toHaveBeenCalledWith(feed.id);
  });
});
