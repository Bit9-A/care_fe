import {
  DOSAGE_UNITS_CODES,
  MEDICATION_REQUEST_TIMING_OPTIONS,
  MedicationRequestDosageInstruction,
  TimingBounds,
  timingBoundsToRepeat,
} from "@/types/emr/medicationRequest/medicationRequest";

/** Unidad de dosis por defecto cuando el producto no trae una. */
export const DEFAULT_DOSE_UNIT = { ...DOSAGE_UNITS_CODES[0] };

export const DOSE_CHIPS = ["1", "2", "3"] as const;
export const DURATION_CHIPS = [3, 5, 7, 10] as const;

export interface FrequencyChip {
  id: string;
  /** Clave en MEDICATION_REQUEST_TIMING_OPTIONS; ausente si es "a demanda". */
  timingKey?: string;
  asNeeded?: boolean;
}

/**
 * Frecuencias de uso diario, en el orden en que un médico las busca.
 * "Solo si es necesario" no lleva horario: se marca como PRN.
 */
export const FREQUENCY_CHIPS: FrequencyChip[] = [
  { id: "qd", timingKey: "QD" },
  { id: "bid", timingKey: "BID" },
  { id: "tid", timingKey: "TID" },
  { id: "q6h", timingKey: "Q6H" },
  { id: "q8h", timingKey: "Q8H" },
  { id: "q12h", timingKey: "Q12H" },
  { id: "prn", asNeeded: true },
];

/** Frecuencia en formato FHIR, conservando la duración ya elegida. */
export function applyFrequency(
  instruction: MedicationRequestDosageInstruction,
  chip: FrequencyChip,
): MedicationRequestDosageInstruction {
  if (chip.asNeeded) {
    return { ...instruction, as_needed_boolean: true, timing: undefined };
  }

  const option = chip.timingKey
    ? MEDICATION_REQUEST_TIMING_OPTIONS[chip.timingKey]
    : undefined;
  if (!option) return instruction;

  // Las opciones traen un bounds_duration de 1 día propio: se descarta para no
  // pisar la duración que eligió el médico.
  const repeat = { ...option.timing.repeat };
  delete repeat.bounds_duration;
  delete repeat.bounds_range;
  delete repeat.bounds_period;
  const currentBounds = {
    bounds_duration: instruction.timing?.repeat?.bounds_duration,
    bounds_range: instruction.timing?.repeat?.bounds_range,
    bounds_period: instruction.timing?.repeat?.bounds_period,
  };

  return {
    ...instruction,
    as_needed_boolean: false,
    timing: {
      ...instruction.timing,
      repeat: { ...repeat, ...currentBounds },
      code: option.timing.code,
    },
  };
}

/**
 * Duración en días. Sin frecuencia no hay `timing.repeat` donde escribirla, así
 * que se devuelve la instrucción intacta.
 */
export function applyDuration(
  instruction: MedicationRequestDosageInstruction,
  days: number | null,
): MedicationRequestDosageInstruction {
  if (instruction.as_needed_boolean || !instruction.timing?.repeat) {
    return instruction;
  }

  const bounds: TimingBounds | undefined = days
    ? { type: "duration", value: { value: String(days), unit: "d" } }
    : undefined;

  return {
    ...instruction,
    timing: {
      ...instruction.timing,
      repeat: {
        ...instruction.timing.repeat,
        ...timingBoundsToRepeat(bounds),
      },
    },
  };
}

/** Cantidad de dosis por toma, manteniendo la unidad actual. */
export function applyDose(
  instruction: MedicationRequestDosageInstruction,
  value: string,
): MedicationRequestDosageInstruction {
  const unit =
    instruction.dose_and_rate?.dose_quantity?.unit ?? DEFAULT_DOSE_UNIT;

  return {
    ...instruction,
    dose_and_rate: {
      type: "ordered",
      dose_quantity: { value, unit },
    },
  };
}

/** Días de tratamiento elegidos, o null si es continuo / a demanda. */
export function readDurationDays(
  instruction: MedicationRequestDosageInstruction,
): number | null {
  if (instruction.as_needed_boolean) return null;
  const bounds = instruction.timing?.repeat?.bounds_duration;
  if (!bounds || bounds.unit !== "d") return null;
  const days = Number(bounds.value);
  return Number.isFinite(days) && days > 0 ? days : null;
}

/** La receta guiada no deja avanzar sin dosis, frecuencia y duración. */
export function isScheduleComplete(
  instruction: MedicationRequestDosageInstruction,
): boolean {
  const hasDose = Boolean(instruction.dose_and_rate?.dose_quantity?.value);
  if (!hasDose) return false;
  if (instruction.as_needed_boolean) return true;
  const hasFrequency = Boolean(instruction.timing?.repeat?.frequency);
  const hasDuration = readDurationDays(instruction) !== null;
  return hasFrequency && hasDuration;
}
