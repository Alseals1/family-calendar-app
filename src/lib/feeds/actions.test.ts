import { beforeEach, describe, expect, it, vi } from "vitest";
import { CALENDAR_PATH, HOME_SCREEN_PATH, SETTINGS_PATH } from "@/lib/auth/redirects";
import { FEED_COPY } from "@/lib/copy";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./mutations", () => ({
  addFeed: vi.fn(),
  refreshFeed: vi.fn(),
  removeFeed: vi.fn(),
  renameFeed: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addFeedAction } from "./actions";
import { addFeed } from "./mutations";

const ID = "11111111-1111-4111-8111-111111111111";
const input = { name: "Example School", url: "https://school.example.test/cal.ics" };
const pages = [[SETTINGS_PATH], [CALENDAR_PATH], [HOME_SCREEN_PATH]];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createClient).mockResolvedValue({} as never);
});

describe("addFeedAction", () => {
  it("revalidates Settings, Calendar and Home when the feed is added", async () => {
    vi.mocked(addFeed).mockResolvedValue({ status: "ok", id: ID, changed: 2 });
    expect(await addFeedAction(input, "UTC")).toEqual({ status: "ok", id: ID, changed: 2 });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual(pages);
  });

  it("revalidates them when the feed is saved but could not be read, so it appears", async () => {
    const unread = { status: "unread", id: ID, reason: FEED_COPY.errors.unreachable } as const;
    vi.mocked(addFeed).mockResolvedValue(unread);
    expect(await addFeedAction(input, "UTC")).toEqual(unread);
    expect(vi.mocked(revalidatePath).mock.calls).toEqual(pages);
  });

  it("revalidates nothing when nothing was saved", async () => {
    vi.mocked(addFeed).mockResolvedValue({ status: "error", formError: FEED_COPY.tooManyFeeds });
    await addFeedAction(input, "UTC");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns field errors for invalid input and adds nothing", async () => {
    const result = await addFeedAction({ name: "", url: "nonsense" }, "UTC");
    expect(result).toEqual({
      status: "error",
      fieldErrors: { name: FEED_COPY.nameRequired, url: FEED_COPY.urlInvalid },
    });
    expect(addFeed).not.toHaveBeenCalled();
  });
});
