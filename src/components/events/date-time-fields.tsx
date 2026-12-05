import { FieldError } from "@/components/auth/field-error";
import { TextField } from "@/components/auth/text-field";
import { EVENT_COPY } from "@/lib/copy";
import { moveStart, type EventFormErrors, type EventFormValues } from "@/lib/events/form-values";
import { CHOICE_INPUT_CLASS } from "@/components/ui/choice";

type DateTimeFieldsProps = {
  values: EventFormValues;
  errors: EventFormErrors;
  onChange: (patch: Partial<EventFormValues>) => void;
};

/**
 * Start and end date and time, plus All day. The time inputs leave the page when All day is on.
 * Changing the start moves the end with it, so the event keeps its length.
 */
export function DateTimeFields({ values, errors, onChange }: DateTimeFieldsProps) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={values.isAllDay}
          onChange={(event) => onChange({ isAllDay: event.target.checked })}
          className={CHOICE_INPUT_CLASS}
        />
        {EVENT_COPY.allDayLabel}
      </label>
      <Row
        prefix="start"
        dateLabel={EVENT_COPY.startDateLabel}
        timeLabel={EVENT_COPY.startTimeLabel}
        date={values.startDate}
        time={values.startTime}
        isAllDay={values.isAllDay}
        error={errors.startTime}
        onDate={(startDate) => onChange(moveStart(values, { startDate }))}
        onTime={(startTime) => onChange(moveStart(values, { startTime }))}
      />
      <Row
        prefix="end"
        dateLabel={EVENT_COPY.endDateLabel}
        timeLabel={EVENT_COPY.endTimeLabel}
        date={values.endDate}
        time={values.endTime}
        isAllDay={values.isAllDay}
        error={errors.endTime}
        onDate={(endDate) => onChange({ endDate })}
        onTime={(endTime) => onChange({ endTime })}
      />
    </div>
  );
}

type RowProps = {
  prefix: "start" | "end";
  dateLabel: string;
  timeLabel: string;
  date: string;
  time: string;
  isAllDay: boolean;
  error?: string;
  onDate: (value: string) => void;
  onTime: (value: string) => void;
};

function Row({ prefix, dateLabel, timeLabel, date, time, isAllDay, error, onDate, onTime }: RowProps) {
  const errorId = `${prefix}-time-error`;
  const invalid = error ? { "aria-invalid": true, "aria-describedby": errorId } : {};
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-3">
        <TextField
          name={`${prefix}Date`}
          label={dateLabel}
          type="date"
          value={date}
          onChange={(event) => onDate(event.target.value)}
          {...invalid}
        />
        {isAllDay ? null : (
          <TextField
            name={`${prefix}Time`}
            label={timeLabel}
            type="time"
            value={time}
            onChange={(event) => onTime(event.target.value)}
            {...invalid}
          />
        )}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
