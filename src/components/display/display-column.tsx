"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";
import { DISPLAY_COPY } from "@/lib/copy";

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
  children: ReactNode;
};

/**
 * One column of the wall display. On a landscape screen it scrolls inside itself, so the page always
 * fits; nobody scrolls a tablet on a wall, so the column returns to its place on its own and says
 * "More below" when rows are hidden. On a portrait screen it is a plain block and the page scrolls.
 */
export function DisplayColumn({ title, tick, followRef, children }: DisplayColumnProps) {
  const headingId = useId();
  const regionRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const touchedAt = useRef(0);
  const [hasMore, setHasMore] = useState(false);

  const measure = useCallback(() => {
    const region = regionRef.current;
    if (region) setHasMore(region.scrollHeight - region.scrollTop - region.clientHeight > SCROLL_SLACK);
  }, []);

  const settle = useCallback(() => {
    const region = regionRef.current;
    if (!region || Date.now() - touchedAt.current < IDLE_MS) return;
    region.scrollTop = followRef?.current?.offsetTop ?? 0;
  }, [followRef]);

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
      <h2 id={headingId} className={SECTION_HEADING_CLASS}>
        {title}
      </h2>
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
