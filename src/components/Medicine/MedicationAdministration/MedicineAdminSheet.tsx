import { useMutation } from "@tanstack/react-query";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import mutate from "@/Utils/request/mutate";
import { MedicationAdministrationRequest } from "@/types/emr/medicationAdministration/medicationAdministration";
import medicationAdministrationApi from "@/types/emr/medicationAdministration/medicationAdministrationApi";
import {
  MedicationRequestRead,
  displayMedicationName,
} from "@/types/emr/medicationRequest/medicationRequest";
import {
  type AdministrableProductType,
  ProductKnowledgeType,
} from "@/types/inventory/productKnowledge/productKnowledge";

import { MedicineAdminForm } from "./MedicineAdminForm";
import {
  GroupedMedication,
  createMedicationAdministrationRequest,
  getLatestActiveRequest,
} from "./utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  medications: MedicationRequestRead[];
  lastAdministeredDates?: Record<string, string>;
  patientId: string;
  encounterId: string;
  productType: AdministrableProductType;
  selectedGroup?: GroupedMedication;
}

interface MedicineListItemProps {
  medicine: MedicationRequestRead;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  administrationRequest?: MedicationAdministrationRequest;
  lastAdministeredDate?: string;
  lastAdministeredBy?: string;
  onAdministrationChange: (request: MedicationAdministrationRequest) => void;
  isValid: (valid: boolean) => void;
  productType: AdministrableProductType;
}

const MedicineListItem = ({
  medicine,
  isSelected,
  onSelect,
  administrationRequest,
  lastAdministeredDate,
  lastAdministeredBy,
  onAdministrationChange,
  isValid,
  productType,
}: MedicineListItemProps) => {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        "rounded-xl border-2 p-4 transition-colors",
        isSelected
          ? "border-emerald-600 bg-emerald-50/40"
          : "border-slate-200 bg-white hover:border-slate-400",
      )}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(!isSelected)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(!isSelected);
          }
        }}
        className="flex cursor-pointer items-start justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="pt-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <Checkbox
              checked={isSelected}
              onCheckedChange={(checked) => onSelect(checked === true)}
              aria-label={t("select_for_administration")}
              className="size-6 rounded-md border-2 border-slate-400 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600"
            />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-semibold text-slate-950">
                {displayMedicationName(medicine)}
              </span>
              {medicine.dosage_instruction.some(
                (di) => di.as_needed_boolean,
              ) && (
                <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
                  {t("as_needed_prn")}
                </span>
              )}
            </div>
            {medicine.note && (
              <p className="text-sm text-slate-700 italic whitespace-pre-wrap break-words">
                {medicine.note}
              </p>
            )}
          </div>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
            isSelected
              ? "bg-emerald-600 text-white"
              : "bg-slate-100 text-slate-700",
          )}
        >
          {isSelected ? t("medicine_selected") : t("medicine_select")}
        </span>
      </div>

      <div
        className={`grid gap-4 overflow-hidden transition-all ${
          isSelected ? "grid-rows-[1fr] mt-4 pt-3 border-t border-emerald-200" : "grid-rows-[0fr]"
        }`}
      >
        <div className="min-h-0">
          {isSelected && administrationRequest && (
            <MedicineAdminForm
              medication={medicine}
              lastAdministeredDate={lastAdministeredDate}
              lastAdministeredBy={lastAdministeredBy}
              formId={medicine.id}
              administrationRequest={administrationRequest}
              onChange={onAdministrationChange}
              isValid={isValid}
              productType={productType}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export function MedicineAdminSheet({
  open,
  onOpenChange,
  medications,
  lastAdministeredDates,
  patientId,
  encounterId,
  selectedGroup,
  productType,
}: Props) {
  const { t } = useTranslation();

  const [selectedMedicines, setSelectedMedicines] = useState<Set<string>>(
    new Set(),
  );
  const [administrationRequests, setAdministrationRequests] = useState<
    Record<string, MedicationAdministrationRequest>
  >({});
  const [formValidation, setFormValidation] = useState<Record<string, boolean>>(
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);

  // Pre-select the latest active request when opening with a selectedGroup
  useEffect(() => {
    if (open && selectedGroup) {
      const latestRequest = getLatestActiveRequest(selectedGroup);
      if (latestRequest) {
        setSelectedMedicines(new Set([latestRequest.id]));
        setAdministrationRequests({
          [latestRequest.id]: createMedicationAdministrationRequest(
            latestRequest,
            encounterId,
          ),
        });
      }
    }
  }, [open, selectedGroup, encounterId]);

  const { mutate: upsertAdministrations, isPending } = useMutation({
    mutationFn: mutate(medicationAdministrationApi.upsert, {
      pathParams: { patientId },
    }),
    onSuccess: () => {
      toast.success(
        t(
          productType === ProductKnowledgeType.medication
            ? "medication_administration_saved"
            : "nutritional_product_administration_saved",
        ),
      );
      handleClose();
    },
  });

  const handleSelect = useCallback(
    (id: string, checked: boolean) => {
      setSelectedMedicines((prev) => {
        const next = new Set(prev);
        if (checked) {
          next.add(id);
          const medicine = medications.find((m) => m.id === id);
          if (medicine) {
            setAdministrationRequests((prev) => ({
              ...prev,
              [id]: createMedicationAdministrationRequest(
                medicine,
                encounterId,
              ),
            }));
          }
        } else {
          next.delete(id);
          setAdministrationRequests((prev) => {
            const { [id]: _, ...rest } = prev;
            return rest;
          });
        }
        return next;
      });
    },
    [medications, encounterId],
  );

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const administrations = Array.from(selectedMedicines).map(
      (id) => administrationRequests[id],
    );
    upsertAdministrations({
      datapoints: administrations,
    });
  };

  const handleClose = () => {
    onOpenChange(false);
    setSelectedMedicines(new Set());
    setAdministrationRequests({});
  };

  const handleAdministrationChange = useCallback(
    (medicineId: string, request: MedicationAdministrationRequest) => {
      setAdministrationRequests((prev) => ({
        ...prev,
        [medicineId]: request,
      }));
    },
    [],
  );

  const handleFormValidation = useCallback(
    (medicineId: string, isValid: boolean) => {
      setFormValidation((prev) => ({
        ...prev,
        [medicineId]: isValid,
      }));
    },
    [],
  );

  const isAllFormsValid = useMemo(
    () =>
      Array.from(selectedMedicines).every((id) => formValidation[id] !== false),
    [selectedMedicines, formValidation],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <SheetHeader className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-6">
            <SheetTitle className="text-xl font-bold text-slate-900">
              {productType === ProductKnowledgeType.medication
                ? t("administer_medicines")
                : t("record_intake")}
            </SheetTitle>
            <p className="text-sm text-slate-700">
              {t("select_medicines_to_administer_hint")}
            </p>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="space-y-3 pb-4">
              {medications.map((medicine) => (
                <MedicineListItem
                  key={medicine.id}
                  medicine={medicine}
                  isSelected={selectedMedicines.has(medicine.id)}
                  onSelect={(checked) => handleSelect(medicine.id, checked)}
                  administrationRequest={administrationRequests[medicine.id]}
                  lastAdministeredDate={lastAdministeredDates?.[medicine.id]}
                  onAdministrationChange={(request) =>
                    handleAdministrationChange(medicine.id, request)
                  }
                  isValid={(valid) => handleFormValidation(medicine.id, valid)}
                  productType={productType}
                />
              ))}
            </div>
          </div>

          <SheetFooter className="shrink-0 border-t border-slate-200 bg-white px-4 py-3.5 sm:px-6">
            <div className="flex w-full flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="h-12 w-full text-base sm:w-auto sm:px-6"
              >
                {t("cancel")}
              </Button>
              <Button
                type="submit"
                className="h-12 w-full bg-primary-700 text-base font-semibold hover:bg-primary-700/90 sm:w-auto sm:px-6"
                disabled={
                  selectedMedicines.size === 0 || isPending || !isAllFormsValid
                }
                onClick={(e) => {
                  e.preventDefault();
                  handleSubmit(e as any);
                }}
              >
                {isPending
                  ? t("saving")
                  : `${
                      productType === ProductKnowledgeType.medication
                        ? t("administer_medicines")
                        : t("record_intake")
                    } (${selectedMedicines.size})`}
              </Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
