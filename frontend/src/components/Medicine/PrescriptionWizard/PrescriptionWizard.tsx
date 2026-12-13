import { Check, ChevronLeft, History } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { ComboboxQuantityInput } from "@/components/Common/ComboboxQuantityInput";
import MedicationValueSetSelect from "@/components/Questionnaire/MedicationValueSetSelect";
import { displayMedicationName } from "@/types/emr/medicationRequest/medicationRequest";

import { Code } from "@/types/base/code/code";
import {
  MedicationRequestCreate,
  MedicationRequestDosageInstruction,
  MedicationRequestRead,
  parseMedicationStringToRequest,
} from "@/types/emr/medicationRequest/medicationRequest";
import { ProductKnowledgeBase } from "@/types/inventory/productKnowledge/productKnowledge";
import { UserReadMinimal } from "@/types/user/user";

import { describeSchedule, unitLabelForValue } from "./describe";
import {
  applyDose,
  applyDuration,
  applyFrequency,
  DOSE_CHIPS,
  DURATION_CHIPS,
  FREQUENCY_CHIPS,
  isScheduleComplete,
  readDurationDays,
} from "./presets";

type Step = 1 | 2 | 3;

interface PrescriptionWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: UserReadMinimal;
  /** Medicamento a editar; sin él el asistente arranca en la búsqueda. */
  initialMedication?: MedicationRequestCreate | null;
  onConfirm: (medication: MedicationRequestCreate) => void;
  /** Últimos medicamentos del paciente, para repetir en un toque. */
  recentMedications?: MedicationRequestRead[];
  lastPrescription?: MedicationRequestRead[];
  onUseRecent?: (medication: MedicationRequestRead) => void;
  onUseLastPrescription?: () => void;
}

function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? "primary" : "outline"}
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className="h-12 rounded-lg px-5 text-base font-medium"
    >
      {children}
    </Button>
  );
}

export function PrescriptionWizard({
  open,
  onOpenChange,
  currentUser,
  initialMedication,
  onConfirm,
  recentMedications = [],
  lastPrescription = [],
  onUseRecent,
  onUseLastPrescription,
}: PrescriptionWizardProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>(1);
  const [draft, setDraft] = useState<MedicationRequestCreate | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    if (initialMedication) {
      setDraft(initialMedication);
      setStep(2);
      return;
    }
    setDraft(null);
    setStep(1);
  }, [open, initialMedication]);

  // Al cambiar de paso el foco vuelve al título: el lector de pantalla anuncia
  // el paso nuevo en vez de quedarse en el botón apretado.
  useEffect(() => {
    if (!open) return;
    headingRef.current?.focus();
  }, [step, open]);

  const instruction: MedicationRequestDosageInstruction = draft
    ?.dosage_instruction?.[0] ?? { as_needed_boolean: false };

  const updateInstruction = (next: MedicationRequestDosageInstruction) => {
    if (!draft) return;
    setDraft({
      ...draft,
      dosage_instruction: [next, ...draft.dosage_instruction.slice(1)],
    });
  };

  const buildMedication = (
    medication?: Code,
    product?: ProductKnowledgeBase,
  ): MedicationRequestCreate => ({
    ...parseMedicationStringToRequest(currentUser, medication, product),
    authored_on: new Date().toISOString(),
    requester: currentUser,
  });

  const handlePickCode = (medication: Code) => {
    setDraft(buildMedication(medication));
    setStep(2);
  };

  const handlePickProduct = (product: ProductKnowledgeBase) => {
    const next = buildMedication(undefined, product);
    if (product.product_type === "consumable") {
      next.dosage_instruction = next.dosage_instruction.map((item) => ({
        ...item,
        as_needed_boolean: true,
        timing: undefined,
      }));
    }
    setDraft(next);
    setStep(2);
  };

  const doseValue = instruction.dose_and_rate?.dose_quantity?.value ?? "";
  const doseUnit = instruction.dose_and_rate?.dose_quantity?.unit;
  const asNeeded = instruction.as_needed_boolean;
  const activeChip = FREQUENCY_CHIPS.find(
    (chip) =>
      (chip.asNeeded && asNeeded) ||
      (!chip.asNeeded &&
        instruction.timing?.code?.code?.toUpperCase() === chip.timingKey),
  );
  const durationDays = readDurationDays(instruction);
  const canConfirm = Boolean(draft) && isScheduleComplete(instruction);

  const summary = describeSchedule(instruction, t);

  const stepTitle: Record<Step, string> = {
    1: t("prescription_step_medication"),
    2: t("prescription_step_schedule"),
    3: t("prescription_step_review"),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <div className="space-y-3 border-b border-gray-200 px-6 py-4">
          <DialogTitle
            ref={headingRef}
            tabIndex={-1}
            className="pr-8 text-xl focus:outline-hidden"
          >
            {initialMedication
              ? t("prescription_edit_medication")
              : t("prescription_add_medication")}
          </DialogTitle>

          <ol className="hidden items-center gap-2 text-sm text-gray-600 sm:flex">
            {([1, 2, 3] as Step[]).map((value) => (
              <li key={value} className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border text-sm font-semibold",
                    step === value &&
                      "border-primary-700 bg-primary-700 text-white",
                    step > value && "border-primary-700 text-primary-700",
                  )}
                  aria-current={step === value ? "step" : undefined}
                >
                  {step > value ? <Check className="size-4" /> : value}
                </span>
                <span
                  className={cn(
                    step === value && "font-semibold text-gray-900",
                  )}
                >
                  {stepTitle[value]}
                </span>
                {value < 3 && <span className="text-gray-300">/</span>}
              </li>
            ))}
          </ol>

          <p className="text-sm font-medium text-gray-700 sm:hidden">
            {t("prescription_step_counter", { step })} · {stepTitle[step]}
          </p>

          <p className="sr-only" aria-live="polite">
            {t("prescription_step_announce", {
              step,
              title: stepTitle[step],
            })}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {step === 1 && (
            <div className="space-y-4">
              {lastPrescription.length > 1 && onUseLastPrescription && (
                <Button
                  type="button"
                  className="h-auto min-h-12 w-full justify-start gap-2 whitespace-normal py-3 text-left text-base"
                  onClick={() => {
                    onUseLastPrescription();
                    onOpenChange(false);
                  }}
                >
                  <History className="size-5" />
                  {t("prescription_use_last", {
                    count: lastPrescription.length,
                  })}
                </Button>
              )}

              {recentMedications.length > 0 && onUseRecent && (
                <div className="space-y-2">
                  <p className="text-base font-semibold text-gray-900">
                    {t("prescription_recent")}
                  </p>
                  <ul className="space-y-2">
                    {recentMedications.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="w-full rounded-lg border border-gray-200 p-3 text-left transition-colors hover:border-primary-400 hover:bg-primary-50"
                          onClick={() => {
                            onUseRecent(item);
                            onOpenChange(false);
                          }}
                        >
                          <span className="block text-base font-medium text-gray-900">
                            {displayMedicationName(item)}
                          </span>
                          <span className="block text-sm text-gray-600">
                            {describeSchedule(item.dosage_instruction?.[0], t)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-gray-200" />
                <span className="text-sm text-gray-500">
                  {t("prescription_or_search")}
                </span>
                <span className="h-px flex-1 bg-gray-200" />
              </div>

              <p className="text-base text-gray-700">
                {t("prescription_search_hint")}
              </p>
              {/* El buscador usa un contenedor `fixed` pensado para el cajón;
                  dentro del diálogo se deja en el flujo. */}
              <div className="[&_.fixed]:static">
                <MedicationValueSetSelect
                  hideTrigger
                  onSelect={handlePickCode}
                  onProductSelect={handlePickProduct}
                  placeholder={t("search_medications")}
                  title={t("select_medication")}
                />
              </div>
            </div>
          )}

          {step === 2 && draft && (
            <div className="space-y-6">
              <p className="text-lg font-semibold text-gray-900">
                {displayMedicationName(draft)}
              </p>

              <section
                role="group"
                aria-labelledby="wizard-dose-label"
                className="space-y-2"
              >
                <Label
                  id="wizard-dose-label"
                  className="text-base font-semibold"
                >
                  {t("prescription_how_much")}
                </Label>
                <div className="flex flex-wrap gap-2">
                  {DOSE_CHIPS.map((value) => (
                    <Chip
                      key={value}
                      active={doseValue === value}
                      onClick={() =>
                        updateInstruction(applyDose(instruction, value))
                      }
                    >
                      {value}{" "}
                      {unitLabelForValue(
                        doseUnit?.code,
                        value,
                        t("prescription_unit"),
                      )}
                    </Chip>
                  ))}
                </div>
                <div className="max-w-56">
                  <ComboboxQuantityInput
                    quantity={instruction.dose_and_rate?.dose_quantity}
                    onChange={(quantity) => {
                      if (!quantity) {
                        updateInstruction({
                          ...instruction,
                          dose_and_rate: undefined,
                        });
                        return;
                      }
                      updateInstruction({
                        ...instruction,
                        dose_and_rate: {
                          type: "ordered",
                          dose_quantity: quantity,
                        },
                      });
                    }}
                  />
                </div>
              </section>

              <section
                role="group"
                aria-labelledby="wizard-frequency-label"
                className="space-y-2"
              >
                <Label
                  id="wizard-frequency-label"
                  className="text-base font-semibold"
                >
                  {t("prescription_how_often")}
                </Label>
                <div className="flex flex-wrap gap-2">
                  {FREQUENCY_CHIPS.map((chip) => (
                    <Chip
                      key={chip.id}
                      active={activeChip?.id === chip.id}
                      onClick={() =>
                        updateInstruction(applyFrequency(instruction, chip))
                      }
                    >
                      {t(`prescription_frequency_${chip.id}`)}
                    </Chip>
                  ))}
                </div>
              </section>

              <section
                role="group"
                aria-labelledby="wizard-duration-label"
                className="space-y-2"
              >
                <Label
                  id="wizard-duration-label"
                  className="text-base font-semibold"
                >
                  {t("prescription_for_how_long")}
                </Label>
                <div className="flex flex-wrap gap-2">
                  {DURATION_CHIPS.map((days) => (
                    <Chip
                      key={days}
                      active={durationDays === days}
                      disabled={asNeeded}
                      onClick={() =>
                        updateInstruction(applyDuration(instruction, days))
                      }
                    >
                      {t("prescription_duration_days", { count: days })}
                    </Chip>
                  ))}
                  <Chip
                    active={
                      !asNeeded &&
                      durationDays === null &&
                      Boolean(instruction.timing?.repeat)
                    }
                    disabled={asNeeded}
                    onClick={() =>
                      updateInstruction(applyDuration(instruction, null))
                    }
                  >
                    {t("prescription_duration_continuous")}
                  </Chip>
                </div>
              </section>

              <section className="space-y-2">
                <Label
                  htmlFor="wizard-note"
                  className="text-base font-semibold"
                >
                  {t("prescription_note_for_patient")}
                </Label>
                <Textarea
                  id="wizard-note"
                  className="min-h-20 text-base"
                  placeholder={t("prescription_note_for_patient_placeholder")}
                  value={draft.note ?? ""}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      note: event.target.value || undefined,
                    })
                  }
                />
              </section>

              <p className="text-sm text-gray-600">
                {t("prescription_advanced_hint")}
              </p>
            </div>
          )}

          {step === 3 && draft && (
            <div className="space-y-4">
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <p className="text-lg font-semibold text-gray-900">
                  {displayMedicationName(draft)}
                </p>
                <p className="mt-1 text-base text-gray-800">{summary}</p>
                {draft.note && (
                  <p className="mt-2 text-base text-gray-700">{draft.note}</p>
                )}
              </div>
              <p className="text-sm text-gray-600">
                {t("prescription_review_hint")}
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-between gap-3 border-t border-gray-200 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            className="h-12 text-base"
            onClick={() => {
              if (step === 1) {
                onOpenChange(false);
                return;
              }
              setStep((step - 1) as Step);
            }}
          >
            <ChevronLeft className="size-4" />
            {step === 1 ? t("cancel") : t("back")}
          </Button>

          {step === 2 && (
            <Button
              type="button"
              className="h-12 flex-1 text-base"
              disabled={!canConfirm}
              onClick={() => setStep(3)}
            >
              {t("prescription_review")}
            </Button>
          )}

          {step === 3 && (
            <Button
              type="button"
              className="h-12 flex-1 text-base"
              disabled={!canConfirm}
              onClick={() => {
                if (!draft) return;
                onConfirm(draft);
                onOpenChange(false);
              }}
            >
              {initialMedication
                ? t("prescription_save_changes")
                : t("prescription_add_to_prescription")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
