import { useId, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import { FacilityWorkingHours } from "@/types/facility/facility";

const DAYS_OF_WEEK = [0, 1, 2, 3, 4, 5, 6];

export type WorkingHoursMode = "closed" | "24_hours" | "open";

const MODE_LABEL_KEYS: Record<WorkingHoursMode, string> = {
  closed: "closed",
  "24_hours": "open_24_hours",
  open: "working_hours_custom",
};

// The API may serialize times as "HH:mm:ss"; the inputs and payloads use "HH:mm".
function normalizeTime(value: string | null | undefined): string | null {
  return value ? value.slice(0, 5) : null;
}

function getMode(entry: FacilityWorkingHours): WorkingHoursMode {
  if (entry.is_closed) {
    return "closed";
  }
  if (entry.is_24_hours) {
    return "24_hours";
  }
  return "open";
}

function closedEntry(dayOfWeek: number): FacilityWorkingHours {
  return {
    day_of_week: dayOfWeek,
    is_closed: true,
    is_24_hours: false,
    open_time: null,
    close_time: null,
  };
}

/**
 * Builds one row per weekday (Monday → Sunday), defaulting missing days to
 * closed. Rows for closed/24 hour days never carry times.
 */
export function normalizeWorkingHours(
  rows?: FacilityWorkingHours[] | null,
): FacilityWorkingHours[] {
  return DAYS_OF_WEEK.map((dayOfWeek) => {
    const row = rows?.find((item) => item.day_of_week === dayOfWeek);
    if (!row) {
      return closedEntry(dayOfWeek);
    }
    const isClosed = !!row.is_closed;
    const is24Hours = !isClosed && !!row.is_24_hours;
    return {
      day_of_week: dayOfWeek,
      is_closed: isClosed,
      is_24_hours: is24Hours,
      open_time: isClosed || is24Hours ? null : normalizeTime(row.open_time),
      close_time: isClosed || is24Hours ? null : normalizeTime(row.close_time),
    };
  });
}

export function createDefaultWorkingHours(): FacilityWorkingHours[] {
  return normalizeWorkingHours();
}

interface Props {
  value: FacilityWorkingHours[];
  onChange: (value: FacilityWorkingHours[]) => void;
  /** Validation messages keyed by `day_of_week`. */
  errors?: Partial<Record<number, string>>;
  /** Id of the section heading that names the whole group. */
  labelledBy?: string;
  disabled?: boolean;
}

export function FacilityWorkingHoursField({
  value,
  onChange,
  errors,
  labelledBy,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const baseId = useId();
  const entries = useMemo(() => normalizeWorkingHours(value), [value]);

  const updateEntry = (
    dayOfWeek: number,
    changes: Partial<FacilityWorkingHours>,
  ) => {
    onChange(
      entries.map((entry) =>
        entry.day_of_week === dayOfWeek ? { ...entry, ...changes } : entry,
      ),
    );
  };

  const handleModeChange = (
    dayOfWeek: number,
    mode: WorkingHoursMode,
  ): void => {
    const isOpen = mode === "open";
    const current = entries.find((entry) => entry.day_of_week === dayOfWeek);
    updateEntry(dayOfWeek, {
      is_closed: mode === "closed",
      is_24_hours: mode === "24_hours",
      open_time: isOpen ? (current?.open_time ?? null) : null,
      close_time: isOpen ? (current?.close_time ?? null) : null,
    });
  };

  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      className="divide-y divide-gray-100"
    >
      {entries.map((entry) => {
        const dayOfWeek = entry.day_of_week;
        const dayLabel = t(`DAYS_OF_WEEK__${dayOfWeek}`);
        const mode = getMode(entry);
        const error = errors?.[dayOfWeek];

        const rowId = `${baseId}-day-${dayOfWeek}`;
        const dayLabelId = `${rowId}-label`;
        const errorId = `${rowId}-error`;
        const openTimeId = `${rowId}-open-time`;
        const closeTimeId = `${rowId}-close-time`;

        return (
          <div
            key={dayOfWeek}
            className="grid grid-cols-1 gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[8rem_1fr] sm:items-start"
          >
            <span
              id={dayLabelId}
              className="text-sm font-medium text-gray-700 sm:pt-1.5"
            >
              {dayLabel}
            </span>

            <div className="space-y-2">
              <RadioGroup
                aria-labelledby={
                  labelledBy ? `${labelledBy} ${dayLabelId}` : dayLabelId
                }
                aria-invalid={!!error}
                aria-describedby={error ? errorId : undefined}
                value={mode}
                onValueChange={(next) =>
                  handleModeChange(dayOfWeek, next as WorkingHoursMode)
                }
                disabled={disabled}
                className="flex flex-wrap gap-x-4 gap-y-2"
              >
                {(Object.keys(MODE_LABEL_KEYS) as WorkingHoursMode[]).map(
                  (option) => {
                    const optionId = `${rowId}-${option}`;
                    return (
                      <div key={option} className="flex items-center gap-2">
                        <RadioGroupItem value={option} id={optionId} />
                        <Label
                          htmlFor={optionId}
                          className="cursor-pointer text-sm font-normal"
                        >
                          {t(MODE_LABEL_KEYS[option])}
                        </Label>
                      </div>
                    );
                  },
                )}
              </RadioGroup>

              {mode === "open" && (
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex flex-col gap-1">
                    <Label
                      htmlFor={openTimeId}
                      className="text-xs font-normal text-gray-500"
                    >
                      {t("opening_time")}
                    </Label>
                    <Input
                      id={openTimeId}
                      type="time"
                      step={60}
                      value={entry.open_time ?? ""}
                      onChange={(event) =>
                        updateEntry(dayOfWeek, {
                          open_time: event.target.value || null,
                        })
                      }
                      disabled={disabled}
                      aria-label={`${t("opening_time")} ${dayLabel}`}
                      aria-invalid={!!error}
                      aria-describedby={error ? errorId : undefined}
                      className="w-32"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label
                      htmlFor={closeTimeId}
                      className="text-xs font-normal text-gray-500"
                    >
                      {t("closing_time")}
                    </Label>
                    <Input
                      id={closeTimeId}
                      type="time"
                      step={60}
                      value={entry.close_time ?? ""}
                      onChange={(event) =>
                        updateEntry(dayOfWeek, {
                          close_time: event.target.value || null,
                        })
                      }
                      disabled={disabled}
                      aria-label={`${t("closing_time")} ${dayLabel}`}
                      aria-invalid={!!error}
                      aria-describedby={error ? errorId : undefined}
                      className="w-32"
                    />
                  </div>
                </div>
              )}

              {error && (
                <p id={errorId} role="alert" className="text-sm text-red-500">
                  {error}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
