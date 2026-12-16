"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { fieldErrors } from "@/lib/auth/schemas";
import { FEED_COPY } from "@/lib/copy";
import { refreshFeedAction, removeFeedAction, renameFeedAction } from "@/lib/feeds/actions";
import { formatRefreshedAt } from "@/lib/feeds/format";
import type { FeedSummary } from "@/lib/feeds/queries";
import { renameFeedSchema } from "@/lib/feeds/schemas";
import { cn } from "@/lib/utils";

type FeedListItemProps = {
  feed: FeedSummary;
  /** The viewer added this feed: only they refresh, rename or remove it (D-32). */
  isMine: boolean;
};

/**
 * One calendar subscription. Every adult sees its name, who added it, when it was last refreshed
 * and its last error (icon and text). The subscriber also gets Refresh now, Rename and Remove; the
 * link itself is never shown, to anyone. Results are announced politely.
 */
export function FeedListItem({ feed, isMine }: FeedListItemProps) {
  const timeZone = useBrowserTimeZone();
  const [renaming, setRenaming] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [status, setStatus] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const [removing, startRemove] = useTransition();

  function refresh() {
    setStatus("");
    startRefresh(async () => {
      const result = await refreshFeedAction(feed.id, timeZone ?? "UTC");
      setStatus(result.status === "ok" ? FEED_COPY.refreshedToast : result.formError);
    });
  }

  function remove() {
    startRemove(async () => {
      const result = await removeFeedAction(feed.id);
      if (result.status === "ok") {
        setConfirmRemove(false);
        toast.success(FEED_COPY.removedToast);
        return;
      }
      toast.error(result.formError);
    });
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="break-words font-semibold">{feed.name}</p>
          <p className="text-sm text-muted-foreground">{FEED_COPY.addedBy(feed.addedByName)}</p>
          <p className="text-sm text-muted-foreground">
            {feed.lastRefreshedAt ? (
              <>
                {FEED_COPY.lastRefreshedLabel}{" "}
                <time dateTime={feed.lastRefreshedAt} className="mono-figures">
                  {timeZone ? formatRefreshedAt(feed.lastRefreshedAt, timeZone) : null}
                </time>
              </>
            ) : (
              FEED_COPY.neverRefreshed
            )}
          </p>
        </div>
        {isMine ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={refresh} disabled={refreshing} aria-busy={refreshing || undefined}>
              <RefreshCw aria-hidden="true" className={cn("size-4", refreshing && "motion-safe:animate-spin")} />
              {refreshing ? FEED_COPY.refreshing : FEED_COPY.refreshNow}
            </Button>
            <Button
              variant="outline"
              aria-label={FEED_COPY.renameLabel(feed.name)}
              aria-expanded={renaming}
              onClick={() => setRenaming((open) => !open)}
            >
              {FEED_COPY.rename}
            </Button>
            <Button variant="outline" aria-label={FEED_COPY.removeLabel(feed.name)} onClick={() => setConfirmRemove(true)}>
              {FEED_COPY.remove}
            </Button>
          </div>
        ) : null}
      </div>
      {feed.lastError ? (
        <p className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{FEED_COPY.errors[feed.lastError]}</span>
        </p>
      ) : null}
      {isMine && renaming ? <RenameFeedForm feed={feed} onDone={() => setRenaming(false)} /> : null}
      {isMine ? (
        <p role="status" aria-live="polite" className="text-sm empty:hidden">
          {status}
        </p>
      ) : null}
      {isMine ? (
        <ResponsiveDialog
          open={confirmRemove}
          onClose={() => setConfirmRemove(false)}
          title={FEED_COPY.removeConfirmTitle}
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirmRemove(false)} disabled={removing}>
                {FEED_COPY.cancel}
              </Button>
              <Button variant="destructive" onClick={remove} disabled={removing}>
                {removing ? FEED_COPY.removing : FEED_COPY.removeConfirm}
              </Button>
            </>
          }
        >
          <p>{FEED_COPY.removeConfirmBody(feed.name)}</p>
        </ResponsiveDialog>
      ) : null}
    </li>
  );
}

function RenameFeedForm({ feed, onDone }: { feed: FeedSummary; onDone: () => void }) {
  const id = useId();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = renameFeedSchema.safeParse({ id: feed.id, name: new FormData(event.currentTarget).get("name") });
    if (!parsed.success) {
      setError(fieldErrors(parsed).name ?? FEED_COPY.renameFailed);
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const result = await renameFeedAction(parsed.data);
      if (result.status === "ok") {
        toast.success(FEED_COPY.renamedToast);
        onDone();
        return;
      }
      setError(("fieldErrors" in result ? result.fieldErrors.name : undefined) ?? result.formError);
    });
  }

  const nameId = `${id}-name`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{FEED_COPY.nameLabel}</Label>
        <Input
          id={nameId}
          name="name"
          autoComplete="off"
          defaultValue={feed.name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${nameId}-error` : undefined}
        />
        <FieldError id={`${nameId}-error`} message={error} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? FEED_COPY.renamePending : FEED_COPY.renameSubmit}
        </Button>
        <Button variant="outline" onClick={onDone} disabled={pending}>
          {FEED_COPY.cancel}
        </Button>
      </div>
    </form>
  );
}
