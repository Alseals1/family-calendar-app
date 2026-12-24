import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEED_COPY } from "@/lib/copy";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/feeds/actions", () => ({ addFeedAction: vi.fn() }));

import { toast } from "sonner";
import { addFeedAction } from "@/lib/feeds/actions";
import { AddFeedForm } from "./add-feed-form";

beforeEach(() => {
  vi.mocked(addFeedAction).mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.warning).mockClear();
  vi.mocked(toast.error).mockClear();
});

async function submit(url = "https://school.example.test/cal.ics") {
  fill("Example School", url);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: FEED_COPY.addSubmit }));
  });
}

const unread = { status: "unread", id: "f", reason: FEED_COPY.errors.not_a_calendar } as const;

function fill(name: string, url: string) {
  fireEvent.change(screen.getByLabelText(FEED_COPY.nameLabel), { target: { value: name } });
  fireEvent.change(screen.getByLabelText(FEED_COPY.urlLabel), { target: { value: url } });
}

describe("AddFeedForm", () => {
  it("has labelled name and link fields, the link as a URL input", () => {
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    const url = screen.getByLabelText(FEED_COPY.urlLabel);
    expect(url).toHaveAttribute("type", "url");
    expect(url).toHaveAttribute("inputmode", "url");
    expect(url).toHaveAttribute("autocomplete", "off");
  });

  it("shows inline errors, keeps what was typed and calls nothing", async () => {
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    fill("", "ftp://school.example.test/cal.ics");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.addSubmit }));
    });
    expect(screen.getByText(FEED_COPY.nameRequired)).toBeInTheDocument();
    expect(screen.getByText(FEED_COPY.urlInvalid)).toBeInTheDocument();
    expect(screen.getByLabelText(FEED_COPY.urlLabel)).toHaveValue("ftp://school.example.test/cal.ics");
    expect(screen.getByLabelText(FEED_COPY.urlLabel)).toHaveAttribute("aria-invalid", "true");
    expect(addFeedAction).not.toHaveBeenCalled();
  });

  it("adds a valid feed with the browser's time zone and clears the form", async () => {
    vi.mocked(addFeedAction).mockResolvedValue({ status: "ok", id: "f", changed: 3 });
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    fill("Example School", "webcal://school.example.test/cal.ics");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.addSubmit }));
    });
    expect(addFeedAction).toHaveBeenCalledWith(
      { name: "Example School", url: "https://school.example.test/cal.ics" },
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    expect(toast.success).toHaveBeenCalledWith(FEED_COPY.addedToast);
    expect(screen.getByLabelText(FEED_COPY.urlLabel)).toHaveValue("");
  });

  it("shows the action's refusal with an icon and text, and keeps the input", async () => {
    vi.mocked(addFeedAction).mockResolvedValue({ status: "error", formError: FEED_COPY.tooManyFeeds });
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    fill("Example School", "https://school.example.test/cal.ics");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.addSubmit }));
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(FEED_COPY.tooManyFeeds);
    expect(alert.querySelector("svg.lucide-triangle-alert")).not.toBeNull();
    expect(screen.getByLabelText(FEED_COPY.nameLabel)).toHaveValue("Example School");
  });

  it("says under the link field that a calendar the family has would show twice", async () => {
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    const url = screen.getByLabelText(FEED_COPY.urlLabel);
    expect(screen.getByText(FEED_COPY.duplicateHint)).toBeVisible();
    expect(url).toHaveAccessibleDescription(`${FEED_COPY.urlHint} ${FEED_COPY.duplicateHint}`);

    fill("Example School", "ftp://school.example.test/cal.ics");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.addSubmit }));
    });
    expect(url).toHaveAccessibleDescription(
      `${FEED_COPY.urlHint} ${FEED_COPY.duplicateHint} ${FEED_COPY.urlInvalid}`,
    );
  });

  it("shows that the link is already added, and keeps both fields", async () => {
    const refusal = FEED_COPY.alreadyAdded("Example School");
    vi.mocked(addFeedAction).mockResolvedValue({ status: "error", formError: refusal });
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    fill("School copy", "https://school.example.test/cal.ics");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: FEED_COPY.addSubmit }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(refusal);
    expect(screen.getByLabelText(FEED_COPY.nameLabel)).toHaveValue("School copy");
    expect(screen.getByLabelText(FEED_COPY.urlLabel)).toHaveValue("https://school.example.test/cal.ics");
  });

  it("says a saved calendar could not be read, clears the form and shows no toast", async () => {
    vi.mocked(addFeedAction).mockResolvedValue(unread);
    render(<AddFeedForm testOrigin={null} unreadFeedIds={["f"]} />);
    await submit();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(FEED_COPY.addedUnread(unread.reason));
    expect(alert.querySelector("svg.lucide-triangle-alert")).not.toBeNull();
    expect(screen.getByLabelText(FEED_COPY.nameLabel)).toHaveValue("");
    expect(screen.getByLabelText(FEED_COPY.urlLabel)).toHaveValue("");
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("drops that message once the calendar is removed or has refreshed", async () => {
    vi.mocked(addFeedAction).mockResolvedValue(unread);
    const { rerender } = render(<AddFeedForm testOrigin={null} unreadFeedIds={["f"]} />);
    await submit();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears an earlier message on the next submit", async () => {
    vi.mocked(addFeedAction).mockResolvedValueOnce(unread).mockResolvedValue({ status: "ok", id: "g", changed: 2 });
    render(<AddFeedForm testOrigin={null} unreadFeedIds={["f"]} />);
    await submit();
    await submit();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(FEED_COPY.addedToast);
  });

  it("warns when the calendar was read but brought in no events", async () => {
    vi.mocked(addFeedAction).mockResolvedValue({ status: "ok", id: "f", changed: 0 });
    render(<AddFeedForm testOrigin={null} unreadFeedIds={[]} />);
    await submit();
    expect(toast.warning).toHaveBeenCalledWith(FEED_COPY.addedNoEventsToast, { duration: 10_000 });
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByLabelText(FEED_COPY.urlLabel)).toHaveValue("");
  });
});
