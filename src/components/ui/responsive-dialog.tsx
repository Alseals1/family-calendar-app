"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type ResponsiveDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
};

/**
 * A modal on the native `<dialog>`: a bottom sheet below `sm` and a centred dialog from `sm` up, by
 * Tailwind breakpoints alone (no script, so no hydration mismatch). The browser handles focus, the top
 * layer and the backdrop. Esc and a click on the backdrop call `onClose`; the parent owns `open`.
 * Its content is only rendered while open, so a form inside always starts fresh.
 */
export function ResponsiveDialog({ open, onClose, title, description, children, footer }: ResponsiveDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Did the current press begin on the element itself (the backdrop)? A drag that starts in the content
  // and is released over the backdrop still sends its click to the dialog, so the click alone cannot tell.
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Keep the close in React's hands: the parent flips `open`, which closes the element.
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // The element has no padding of its own (the content wrapper has it), so a press and a click that
        // both land on the element itself are a click on the backdrop.
        const wasBackdropPress = pressedBackdrop.current;
        pressedBackdrop.current = false;
        if (wasBackdropPress && event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-panel border border-border bg-surface p-0 text-foreground backdrop:bg-foreground/40",
        "sm:inset-0 sm:m-auto sm:h-fit sm:max-w-lg sm:rounded-panel",
        // Opacity only: the geometry never moves, so tests that measure the dialog stay stable.
        "transition-[opacity,display,overlay] transition-discrete duration-(--duration-fast) ease-out starting:opacity-0",
        "backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-(--duration-fast) starting:backdrop:opacity-0",
        "motion-reduce:transition-none motion-reduce:backdrop:transition-none",
      )}
    >
      {open ? (
        <div className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="break-words font-display text-lg font-semibold">
              {title}
            </h2>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {children}
          {footer ? <div className="flex flex-wrap justify-end gap-2">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}
