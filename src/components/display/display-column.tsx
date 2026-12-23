"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";
import { DISPLAY_COPY } from "@/lib/copy";
import { cn } from "@/lib/utils";

/** After a touch, the column stays where the person left it for this long. */
const IDLE_MS = 30_000;
/** Scroll positions can be fractions of a pixel. */
const SCROLL_SLACK = 2;

type DisplayColumnProps = {
  title: string;
  /** Changes when the column should go back to its place (each minute). */
  tick: number;
  /** What belongs at the top of the column; without it, the column's first row. */
  followRef?: RefObject<HTMLElement | null>;
  /** Under `pinned` rows there is less room: this goes to the top when not everything from `followRef` on fits. */
  tightFollowRef?: RefObject<HTMLElement | null>;
  /** When everything down to the end of this fits, the column stays at its top. */
  fromTopRef?: RefObject<HTMLElement | null>;
  /** Stays between the heading and the part that scrolls. */
  pinned?: ReactNode;
  /** Says which rows are at the top of the scrolling part, once they are scrolled out of view. */
  hiddenAbove?: string;
  children: ReactNode;
};

/**
 * One column of the wall display. On a landscape screen it scrolls inside itself, so the page always
 * fits; nobody scrolls a tablet on a wall, so the column returns to its place on its own and says
 * "More below" when rows are hidden. On a portrait screen it is a plain block and the page scrolls.
 */
export function DisplayColumn({
  title,
  tick,
  followRef,
  tightFollowRef,
  fromTopRef,
  pinned,
  hiddenAbove,
  children,
}: DisplayColumnProps) {
  const headingId = useId();
  const regionRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const touchedAt = useRef(0);
  const [hasMore, setHasMore] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const measure = useCallback(() => {
    const region = regionRef.current;
    const content = contentRef.current;
    if (!region || !content) return;
    // The content's height, not the region's: the spacer is not a hidden row.
    setHasMore(content.scrollHeight - region.scrollTop - region.clientHeight > SCROLL_SLACK);
    setIsScrolled(region.scrollTop > SCROLL_SLACK);
  }, []);

  const settle = useCallback(() => {
    const region = regionRef.current;
    const content = contentRef.current;
    const spacer = spacerRef.current;
    if (!region || !content || !spacer || Date.now() - touchedAt.current < IDLE_MS) return;
    const height = content.scrollHeight;
    // offsetTop is rounded, so a sliver of the gap above stays in view and the row is never clipped.
    const topOf = (ref?: RefObject<HTMLElement | null>) => Math.max(0, (ref?.current?.offsetTop ?? 0) - SCROLL_SLACK);
    let top = topOf(followRef);
    if (tightFollowRef?.current && height - top > region.clientHeight) top = topOf(tightFollowRef);
    const last = fromTopRef?.current;
    if (last && last.offsetTop + last.offsetHeight <= region.clientHeight) top = 0;
    // Near the end of the day the column could not scroll that far, and would cut a row in half at the top.
    const overflows = height > region.clientHeight;
    spacer.style.height = `${overflows ? Math.max(0, top + region.clientHeight - height) : 0}px`;
    region.scrollTop = top;
  }, [followRef, tightFollowRef, fromTopRef]);

  useEffect(settle, [settle, tick]);

  // New events, a late font or a turned tablet change the sizes. The observer also runs once at the start.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !regionRef.current || !contentRef.current) return;
    const observer = new ResizeObserver(() => {
      settle();
      measure();
    });
    observer.observe(regionRef.current);
    observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [settle, measure]);

  const touched = () => {
    touchedAt.current = Date.now();
  };

  return (
    <div className="flex min-w-0 flex-col gap-2 lg:landscape:min-h-0">
      <div className={cn("flex items-baseline justify-between gap-3", SECTION_HEADING_CLASS)}>
        <h2 id={headingId}>{title}</h2>
        {hiddenAbove && isScrolled ? (
          <p className="flex items-center gap-1 text-sm font-normal text-muted-foreground">
            <ChevronUp aria-hidden="true" className="size-4" />
            {hiddenAbove}
          </p>
        ) : null}
      </div>
      {pinned}
      <div
        ref={regionRef}
        role="region"
        aria-labelledby={headingId}
        tabIndex={0}
        onScroll={measure}
        onPointerDown={touched}
        onTouchMove={touched}
        onWheel={touched}
        onKeyDown={touched}
        className="relative focus-ring-inset lg:landscape:min-h-0 lg:landscape:flex-1 lg:landscape:overflow-y-auto"
      >
        <div ref={contentRef} className="flex flex-col gap-2">
          {children}
        </div>
        <div ref={spacerRef} aria-hidden="true" />
      </div>
      {/* Always the same height, so the line changes nothing above it. */}
      <div className="lg:landscape:min-h-6">
        {hasMore ? (
          <p className="flex items-center justify-center gap-1 text-sm text-muted-foreground">
            <ChevronDown aria-hidden="true" className="size-4" />
            {DISPLAY_COPY.moreBelow}
          </p>
        ) : null}
      </div>
    </div>
  );
}
