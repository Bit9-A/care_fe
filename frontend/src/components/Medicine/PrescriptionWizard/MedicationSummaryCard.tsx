import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

import { displayMedicationName } from "@/types/emr/medicationRequest/medicationRequest";

import { MedicationRequestCreate } from "@/types/emr/medicationRequest/medicationRequest";

import { describeSchedule } from "./describe";

interface MedicationSummaryCardProps {
  medication: MedicationRequestCreate;
  disabled?: boolean;
  onEdit: () => void;
  onRemove: () => void;
}

/**
 * Tarjeta de una línea por medicamento: nombre, pauta en lenguaje llano y las
 * dos acciones. Reemplaza la fila de tabla en el modo simple.
 */
export function MedicationSummaryCard({
  medication,
  disabled,
  onEdit,
  onRemove,
}: MedicationSummaryCardProps) {
  const { t } = useTranslation();

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-base font-semibold text-gray-900">
            {displayMedicationName(medication)}
          </p>
          <p className="text-base text-gray-700">
            {describeSchedule(medication.dosage_instruction?.[0], t)}
          </p>
          {medication.note && (
            <p className="text-base text-gray-600">{medication.note}</p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4 text-base"
            onClick={onEdit}
            disabled={disabled}
          >
            {t("edit")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 px-4 text-base text-red-600 hover:text-red-700"
            onClick={onRemove}
            disabled={disabled}
          >
            {t("remove")}
          </Button>
        </div>
      </div>
    </div>
  );
}
