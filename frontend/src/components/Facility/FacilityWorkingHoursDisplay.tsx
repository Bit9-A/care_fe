import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { FacilityWorkingHours } from "@/types/facility/facility";

import { normalizeWorkingHours } from "./FacilityWorkingHoursField";

function formatHours(
  entry: FacilityWorkingHours,
  t: (key: string) => string,
): string {
  if (entry.is_closed) {
    return t("closed");
  }
  if (entry.is_24_hours) {
    return t("open_24_hours");
  }
  if (!entry.open_time || !entry.close_time) {
    return t("working_hours_not_reported");
  }
  const firstRange = `${entry.open_time}–${entry.close_time}`;
  // A split shift ("jornada partida") lists both ranges on the same line.
  if (!entry.open_time_2 || !entry.close_time_2) {
    return firstRange;
  }
  return `${firstRange} / ${entry.open_time_2}–${entry.close_time_2}`;
}

interface Props {
  workingHours?: FacilityWorkingHours[] | null;
  className?: string;
}

export function FacilityWorkingHoursDisplay({
  workingHours,
  className,
}: Props) {
  const { t } = useTranslation();

  if (!workingHours || workingHours.length === 0) {
    return (
      <p className={cn("text-sm text-gray-500", className)}>
        {t("working_hours_not_reported")}
      </p>
    );
  }

  return (
    <dl
      className={cn(
        "grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm",
        className,
      )}
    >
      {normalizeWorkingHours(workingHours).map((entry) => (
        <Fragment key={entry.day_of_week}>
          <dt className="text-gray-500">
            {t(`DAYS_OF_WEEK__${entry.day_of_week}`)}
          </dt>
          <dd className="text-gray-700">{formatHours(entry, t)}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
