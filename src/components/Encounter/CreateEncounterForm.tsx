import careConfig from "@careConfig";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Stethoscope,
} from "lucide-react";
import { navigate } from "raviger";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import * as z from "zod";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { TagSelectorPopover } from "@/components/Tags/TagAssignmentSheet";

import { useShortcutSubContext } from "@/context/ShortcutContext";
import FacilityOrganizationSelector from "@/pages/Facility/settings/organizations/components/FacilityOrganizationSelector";
import {
  ENCOUNTER_CLASS_ICONS,
  ENCOUNTER_PRIORITY,
  EncounterCreate,
  EncounterRead,
  EncounterStatus,
} from "@/types/emr/encounter/encounter";
import encounterApi from "@/types/emr/encounter/encounterApi";
import { TagConfig, TagResource } from "@/types/emr/tagConfig/tagConfig";
import useTagConfigs from "@/types/emr/tagConfig/useTagConfig";
import { ShortcutBadge } from "@/Utils/keyboardShortcutComponents";
import mutate from "@/Utils/request/mutate";

interface Props {
  patientId: string;
  facilityId: string;
  patientName: string;
  appointment?: string;
  trigger?: React.ReactNode;
  onSuccess?: (encounter: EncounterRead) => void;
  disableRedirectOnSuccess?: boolean;
  defaultOpen?: boolean;
  defaultStatus?:
    | EncounterStatus.PLANNED
    | EncounterStatus.IN_PROGRESS
    | EncounterStatus.ON_HOLD;
}

export default function CreateEncounterForm({
  patientId,
  facilityId,
  patientName,
  appointment,
  trigger,
  onSuccess,
  disableRedirectOnSuccess = false,
  defaultOpen = false,
  defaultStatus = EncounterStatus.PLANNED,
}: Props) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [step, setStep] = useState<1 | 2>(1);
  const [showAdditional, setShowAdditional] = useState(false);
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  useShortcutSubContext();

  const encounterFormSchema = z
    .object({
      status: z.enum([
        EncounterStatus.PLANNED,
        EncounterStatus.IN_PROGRESS,
        EncounterStatus.ON_HOLD,
      ] as const),
      encounter_class: z.enum(careConfig.encounterClasses),
      priority: z.enum(ENCOUNTER_PRIORITY),
      organizations: z.array(z.string()).min(1, {
        message: t("at_least_one_department_is_required"),
      }),
      start_date: z.string(),
      tags: z.array(z.string()),
    })
    .refine(
      (data) => {
        if (
          data.status !== EncounterStatus.PLANNED &&
          new Date(data.start_date) > new Date()
        ) {
          return false;
        }
        return true;
      },
      {
        message: t("encounter_future_date_restriction"),
        path: ["start_date"],
      },
    );

  const form = useForm({
    resolver: zodResolver(encounterFormSchema),
    defaultValues: {
      status: defaultStatus,
      encounter_class: careConfig.defaultEncounterType,
      priority: "routine",
      organizations: [],
      start_date: new Date().toISOString(),
      tags: [],
    },
  });

  const selectedStatus = form.watch("status");
  const selectedOrganizations = form.watch("organizations");
  const startDateValue = form.watch("start_date");
  const currentStartDate = startDateValue
    ? new Date(startDateValue)
    : new Date();

  const tagIds = form.watch("tags");
  const tagQueries = useTagConfigs({ ids: tagIds, facilityId });
  const selectedTags = tagQueries
    .map((query) => query.data)
    .filter(Boolean) as TagConfig[];

  const { mutate: createEncounter, isPending } = useMutation({
    mutationFn: mutate(encounterApi.create),
    onSuccess: (data: EncounterRead) => {
      toast.success(t("encounter_created"));
      setIsOpen(false);
      setStep(1);
      setShowAdditional(false);
      form.reset();
      queryClient.invalidateQueries({ queryKey: ["encounters", patientId] });
      onSuccess?.(data);
      if (!disableRedirectOnSuccess) {
        navigate(
          `/facility/${facilityId}/patient/${patientId}/encounter/${data.id}/updates`,
        );
      }
    },
  });

  function onSubmit(data: z.infer<typeof encounterFormSchema>) {
    const encounterRequest: EncounterCreate = {
      ...data,
      patient: patientId,
      facility: facilityId,
      period: {
        start: data.start_date,
      },
      tags: data.tags,
      appointment: appointment,
    };

    createEncounter(encounterRequest);
  }

  const handleClose = () => {
    setIsOpen(false);
    setStep(1);
    setShowAdditional(false);
    form.reset();
  };

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          setIsOpen(true);
        } else {
          handleClose();
        }
      }}
    >
      <SheetTrigger asChild>
        {trigger || (
          <Button
            variant="secondary"
            className="h-14 w-full justify-start text-lg"
          >
            <Stethoscope className="mr-4 size-6" />
            {t("create_encounter")}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl lg:max-w-2xl">
        <SheetHeader className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-6">
          <div>
            <SheetTitle className="font-display text-xl font-bold tracking-tight text-slate-900">
              {t("initiate_encounter")}
            </SheetTitle>
            <SheetDescription className="mt-1 text-base text-slate-700">
              <Trans
                i18nKey="begin_clinical_encounter"
                values={{ patientName }}
                components={{
                  strong: <strong className="font-semibold text-slate-950" />,
                }}
              />
            </SheetDescription>
          </div>

          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors",
                  step === 1
                    ? "border-sky-600 bg-sky-50 text-sky-950"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    step === 1
                      ? "bg-sky-600 text-white"
                      : "bg-emerald-600 text-white",
                  )}
                >
                  {step > 1 ? <Check className="size-3.5" /> : "1"}
                </span>
                <span className="truncate">{t("encounter_step_1_title")}</span>
              </button>

              <button
                type="button"
                disabled={selectedOrganizations.length === 0}
                onClick={() => {
                  if (selectedOrganizations.length > 0) setStep(2);
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                  step === 2
                    ? "border-sky-600 bg-sky-50 text-sky-950"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    step === 2
                      ? "bg-sky-600 text-white"
                      : "bg-slate-200 text-slate-700",
                  )}
                >
                  2
                </span>
                <span className="truncate">{t("encounter_step_2_title")}</span>
              </button>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-200"
                style={{ width: step === 1 ? "50%" : "100%" }}
              />
            </div>
          </div>
        </SheetHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
              {step === 1 && (
                <>
                  <FormField
                    control={form.control}
                    name="encounter_class"
                    render={({ field }) => (
                      <FormItem className="space-y-3">
                        <FormLabel className="text-base font-semibold text-slate-900">
                          1. {t("type_of_encounter")}
                        </FormLabel>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {careConfig.encounterClasses.map((value) => {
                            const Icon = ENCOUNTER_CLASS_ICONS[value];
                            const isSelected = field.value === value;
                            return (
                              <Button
                                key={value}
                                type="button"
                                className={cn(
                                  "min-h-[68px] h-auto w-full items-start justify-start gap-3.5 whitespace-normal rounded-xl border-2 px-4 py-3.5 text-left transition-colors",
                                  isSelected
                                    ? "border-sky-600 bg-sky-50 text-slate-950 hover:bg-sky-50"
                                    : "border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50",
                                )}
                                variant="outline"
                                onClick={() => field.onChange(value)}
                              >
                                <span
                                  className={cn(
                                    "flex size-10 shrink-0 items-center justify-center rounded-lg",
                                    isSelected
                                      ? "bg-sky-600 text-white"
                                      : "bg-slate-100 text-slate-700",
                                  )}
                                >
                                  <Icon className="size-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-base font-semibold leading-snug text-slate-950">
                                    {t(`encounter_class__${value}`)}
                                  </span>
                                  <span className="mt-0.5 block text-sm leading-snug text-slate-700">
                                    {t(`encounter_class_description__${value}`)}
                                  </span>
                                </span>
                              </Button>
                            );
                          })}
                        </div>
                        <FormMessage className="text-sm" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="organizations"
                    render={({ field }) => (
                      <FormItem className="space-y-3">
                        <FormLabel className="text-base font-semibold text-slate-900">
                          2. {t("encounter_department_required_label")}
                        </FormLabel>
                        <FacilityOrganizationSelector
                          facilityId={facilityId}
                          value={field.value}
                          onChange={(value) => {
                            if (value === null) {
                              form.setValue("organizations", [], {
                                shouldValidate: true,
                              });
                            } else {
                              form.setValue("organizations", value, {
                                shouldValidate: true,
                              });
                            }
                          }}
                          favoriteList="encounter_departments"
                        />
                        {selectedOrganizations.length === 0 && (
                          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-950">
                            {t("encounter_select_department_hint")}
                          </p>
                        )}
                        <FormMessage className="text-sm" />
                      </FormItem>
                    )}
                  />
                </>
              )}

              {step === 2 && (
                <>
                  <FormField
                    control={form.control}
                    name="priority"
                    render={({ field }) => {
                      const quickPriorities = [
                        {
                          value: "routine" as const,
                          hint: t("encounter_priority_routine_hint"),
                        },
                        {
                          value: "urgent" as const,
                          hint: t("encounter_priority_urgent_hint"),
                        },
                        {
                          value: "emergency" as const,
                          hint: t("encounter_priority_emergency_hint"),
                        },
                      ];
                      return (
                        <FormItem className="space-y-3">
                          <FormLabel className="text-base font-semibold text-slate-900">
                            3. {t("priority")}
                          </FormLabel>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            {quickPriorities.map((item) => {
                              const isSelected = field.value === item.value;
                              return (
                                <Button
                                  key={item.value}
                                  type="button"
                                  variant="outline"
                                  onClick={() => field.onChange(item.value)}
                                  className={cn(
                                    "min-h-[64px] h-auto w-full flex-col items-start justify-center gap-1 whitespace-normal rounded-xl border-2 px-4 py-3 text-left transition-colors",
                                    isSelected
                                      ? "border-sky-600 bg-sky-50 text-slate-950 hover:bg-sky-50"
                                      : "border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50",
                                  )}
                                >
                                  <span className="text-base font-semibold text-slate-950">
                                    {t(`encounter_priority__${item.value}`)}
                                  </span>
                                  <span className="text-xs leading-snug text-slate-700">
                                    {item.hint}
                                  </span>
                                </Button>
                              );
                            })}
                          </div>
                          <div className="pt-1">
                            <Select
                              onValueChange={field.onChange}
                              value={field.value}
                            >
                              <FormControl>
                                <SelectTrigger
                                  ref={field.ref}
                                  className="h-11 text-base text-slate-900"
                                >
                                  <SelectValue
                                    placeholder={t("encounter_other_priority")}
                                  />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {ENCOUNTER_PRIORITY.map((priority) => (
                                  <SelectItem
                                    key={priority}
                                    value={priority}
                                    className="py-2.5 text-base"
                                  >
                                    {t(`encounter_priority__${priority}`)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <FormMessage className="text-sm" />
                        </FormItem>
                      );
                    }}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => {
                      const statuses = [
                        {
                          value: EncounterStatus.IN_PROGRESS,
                          label: t("in_progress"),
                          hint: t("encounter_status_in_progress_hint"),
                        },
                        {
                          value: EncounterStatus.PLANNED,
                          label: t("planned"),
                          hint: t("encounter_status_planned_hint"),
                        },
                        {
                          value: EncounterStatus.ON_HOLD,
                          label: t("on_hold"),
                          hint: t("encounter_status_on_hold_hint"),
                        },
                      ];
                      return (
                        <FormItem className="space-y-3">
                          <FormLabel className="text-base font-semibold text-slate-900">
                            4. {t("status")}
                          </FormLabel>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            {statuses.map((item) => {
                              const isSelected = field.value === item.value;
                              return (
                                <Button
                                  key={item.value}
                                  type="button"
                                  variant="outline"
                                  onClick={() => field.onChange(item.value)}
                                  className={cn(
                                    "min-h-[64px] h-auto w-full flex-col items-start justify-center gap-1 whitespace-normal rounded-xl border-2 px-4 py-3 text-left transition-colors",
                                    isSelected
                                      ? "border-sky-600 bg-sky-50 text-slate-950 hover:bg-sky-50"
                                      : "border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50",
                                  )}
                                >
                                  <span className="text-base font-semibold text-slate-950">
                                    {item.label}
                                  </span>
                                  <span className="text-xs leading-snug text-slate-700">
                                    {item.hint}
                                  </span>
                                </Button>
                              );
                            })}
                          </div>
                          <FormMessage className="text-sm" />
                        </FormItem>
                      );
                    }}
                  />

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5 text-slate-900">
                        <CalendarClock className="size-5 shrink-0 text-slate-700" />
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {t("date_and_time")}
                          </p>
                          <p className="text-sm text-slate-700">
                            {currentStartDate.toLocaleDateString()} —{" "}
                            {currentStartDate.toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            })}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowAdditional((prev) => !prev)}
                        className="h-11 w-full justify-center gap-2 text-sm font-semibold text-slate-900 sm:w-auto"
                      >
                        {showAdditional ? (
                          <>
                            {t("encounter_hide_additional")}
                            <ChevronUp className="size-4" />
                          </>
                        ) : (
                          <>
                            {t("encounter_edit_datetime")}
                            <ChevronDown className="size-4" />
                          </>
                        )}
                      </Button>
                    </div>

                    {showAdditional && (
                      <div className="space-y-4 border-t border-slate-200 pt-4">
                        <FormField
                          control={form.control}
                          name="start_date"
                          render={({ field }) => {
                            const date = field.value
                              ? new Date(field.value)
                              : new Date();
                            return (
                              <FormItem>
                                <FormLabel className="text-base font-semibold text-slate-900">
                                  {t("date_and_time")}
                                </FormLabel>
                                <div className="flex flex-col gap-2 sm:flex-row">
                                  <DatePicker
                                    date={date}
                                    disabled={(d) =>
                                      selectedStatus !==
                                        EncounterStatus.PLANNED &&
                                      d > new Date()
                                    }
                                    onChange={(newDate) => {
                                      if (!newDate) return;
                                      const updatedDate = new Date(newDate);
                                      updatedDate.setHours(date.getHours());
                                      updatedDate.setMinutes(date.getMinutes());
                                      field.onChange(updatedDate.toISOString());
                                    }}
                                    className="h-11 w-full text-base sm:flex-1"
                                  />
                                  <Input
                                    type="time"
                                    className="h-11 w-full shrink-0 border-slate-300 bg-white text-base shadow-xs sm:w-36"
                                    value={date.toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      hour12: false,
                                    })}
                                    onChange={(e) => {
                                      const [hours, minutes] = e.target.value
                                        .split(":")
                                        .map(Number);
                                      if (isNaN(hours) || isNaN(minutes))
                                        return;
                                      const updatedDate = new Date(date);
                                      updatedDate.setHours(hours);
                                      updatedDate.setMinutes(minutes);
                                      field.onChange(updatedDate.toISOString());
                                    }}
                                  />
                                </div>
                                <FormMessage className="text-sm" />
                              </FormItem>
                            );
                          }}
                        />

                        <FormField
                          control={form.control}
                          name="tags"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-base font-semibold text-slate-900">
                                {t("tags", { count: 2 })}
                              </FormLabel>
                              <FormControl className="mt-0">
                                <TagSelectorPopover
                                  selected={selectedTags}
                                  onChange={(tags) => {
                                    field.onChange(tags.map((tag) => tag.id));
                                  }}
                                  resource={TagResource.ENCOUNTER}
                                  facilityId={facilityId}
                                />
                              </FormControl>
                              <FormMessage className="text-sm" />
                            </FormItem>
                          )}
                        />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 shadow-[0_-10px_20px_-16px_rgba(15,23,42,0.35)] sm:flex-row sm:justify-between sm:px-6">
              {step === 1 ? (
                <>
                  <Button
                    type="button"
                    onClick={handleClose}
                    variant="outline"
                    className="h-12 w-full text-base font-medium sm:w-auto sm:px-6"
                  >
                    {t("cancel")}
                    <ShortcutBadge
                      actionId="cancel-action"
                      className="hidden sm:inline-flex"
                    />
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setStep(2)}
                    disabled={selectedOrganizations.length === 0}
                    className="h-12 w-full gap-2 text-base font-semibold sm:w-auto sm:px-6"
                  >
                    {t("continue")}
                    <ArrowRight className="size-5" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    onClick={() => setStep(1)}
                    variant="outline"
                    className="h-12 w-full gap-2 text-base font-medium sm:w-auto sm:px-6"
                  >
                    <ArrowLeft className="size-5" />
                    {t("back")}
                  </Button>
                  <Button
                    type="submit"
                    className="h-12 w-full gap-2 text-base font-semibold sm:w-auto sm:px-6"
                    disabled={isPending || selectedOrganizations.length === 0}
                  >
                    <Check className="size-5" />
                    {isPending ? t("creating") : t("create_encounter")}
                    <ShortcutBadge
                      actionId="submit-action"
                      className="hidden bg-white sm:inline-flex"
                    />
                  </Button>
                </>
              )}
            </div>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
