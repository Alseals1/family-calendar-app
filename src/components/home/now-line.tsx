import { HOME_COPY } from "@/lib/copy";

/** The now line (DESIGN.md, Signature moves): an accent rule with a time tag, between what is over and what is next. */
export function NowLine({ time }: { time: string }) {
  return (
    <div role="separator" aria-label={HOME_COPY.nowLine(time)} className="flex items-center">
      <span className="rounded-control bg-primary px-2 py-0.5 text-sm font-semibold text-primary-foreground mono-figures">
        {time}
      </span>
      <span className="h-0.5 flex-1 bg-primary" />
    </div>
  );
}
