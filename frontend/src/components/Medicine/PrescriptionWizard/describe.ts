import { TFunction } from "i18next";

import { MedicationRequestDosageInstruction } from "@/types/emr/medicationRequest/medicationRequest";

import { FREQUENCY_CHIPS, readDurationDays } from "./presets";

export const UNIT_LABELS: Record<string, string> = {
  "{tbl}": "tableta",
  g: "g",
  mg: "mg",
  ug: "mcg",
  mL: "ml",
  "[drp]": "gota",
  "[iU]": "UI",
  "{count}": "unidad",
};

export const UNIT_PLURALS: Record<string, string> = {
  "{tbl}": "tabletas",
  "[drp]": "gotas",
  "{count}": "unidades",
};

export function unitLabel(code?: string, fallback?: string): string {
  if (!code) return fallback ?? "";
  return UNIT_LABELS[code] ?? fallback ?? code;
}

/** "1 tableta" / "2 tabletas": elige singular o plural según la cantidad. */
export function unitLabelForValue(
  code: string | undefined,
  value: string,
  fallback?: string,
): string {
  const singular = unitLabel(code, fallback);
  const plural = code ? UNIT_PLURALS[code] : undefined;
  return Number(value) === 1 || !plural ? singular : plural;
}

/**
 * Resumen en lenguaje llano de una pauta: "1 tableta · cada 8 horas · 5 días".
 * Es el texto que ve el médico en la tarjeta y en el paso de confirmación.
 */
export function describeSchedule(
  instruction: MedicationRequestDosageInstruction | undefined,
  t: TFunction,
): string {
  if (!instruction) return "";

  const quantity = instruction.dose_and_rate?.dose_quantity;
  const dose = quantity?.value
    ? `${quantity.value} ${unitLabelForValue(quantity.unit.code, quantity.value, quantity.unit.display)}`
    : "";

  const chip = FREQUENCY_CHIPS.find(
    (item) =>
      (item.asNeeded && instruction.as_needed_boolean) ||
      (!item.asNeeded &&
        instruction.timing?.code?.code?.toUpperCase() === item.timingKey),
  );
  const frequency = chip ? t(`prescription_frequency_${chip.id}`) : "";

  const days = readDurationDays(instruction);
  const duration = instruction.as_needed_boolean
    ? ""
    : days !== null
      ? t("prescription_duration_days", { count: days })
      : t("prescription_duration_continuous");

  return [dose, frequency, duration].filter(Boolean).join(" · ");
}
