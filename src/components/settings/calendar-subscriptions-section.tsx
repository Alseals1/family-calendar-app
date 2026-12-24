import { Link2 } from "lucide-react";
import { FEED_COPY } from "@/lib/copy";
import type { FeedSummary } from "@/lib/feeds/queries";
import { AddFeedForm } from "./add-feed-form";
import { FeedListItem } from "./feed-list-item";
import { SettingsSection } from "./settings-section";

type CalendarSubscriptionsSectionProps = {
  feeds: FeedSummary[];
  userId: string;
  /** The test-only feed origin (null outside a local test site). */
  testOrigin: string | null;
};

/** Calendar subscriptions (T23, #78): the family's feeds, hairline-separated, and the add form. */
export function CalendarSubscriptionsSection({ feeds, userId, testOrigin }: CalendarSubscriptionsSectionProps) {
  return (
    <SettingsSection id="calendar-subscriptions" title={FEED_COPY.sectionTitle} description={FEED_COPY.sectionDescription}>
      {feeds.length === 0 ? (
        <div className="flex items-start gap-3">
          <Link2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-0.5">
            <p className="text-base font-semibold">{FEED_COPY.emptyTitle}</p>
            <p className="text-sm text-muted-foreground">{FEED_COPY.emptyBody}</p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {feeds.map((feed) => (
            <FeedListItem key={feed.id} feed={feed} isMine={feed.createdBy === userId} />
          ))}
        </ul>
      )}
      <AddFeedForm
        testOrigin={testOrigin}
        unreadFeedIds={feeds.filter((feed) => feed.lastRefreshedAt === null).map((feed) => feed.id)}
      />
    </SettingsSection>
  );
}
