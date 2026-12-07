import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  FlaskConical,
  Package,
  Pill,
} from "lucide-react";
import { navigate } from "raviger";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";

import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";

import IconPicker from "@/components/Common/IconPicker";
import Page from "@/components/Common/Page";
import RequirementsSelector from "@/components/Common/RequirementsSelector";
import LocationMultiSelect from "@/components/Location/LocationMultiSelect";

import FacilityOrganizationSelector from "@/pages/Facility/settings/organizations/components/FacilityOrganizationSelector";

// import ValueSetSelect from "@/components/Questionnaire/ValueSetSelect";

import mutate from "@/Utils/request/mutate";
import query from "@/Utils/request/query";
import {
  type HealthcareServiceCreateSpec,
  type HealthcareServiceReadSpec,
  type HealthcareServiceUpdateSpec,
  InternalType,
} from "@/types/healthcareService/healthcareService";
import healthcareServiceApi from "@/types/healthcareService/healthcareServiceApi";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  //   service_type: z.object({
  //     code: z.string().min(1, "Code is required"),
  //     display: z.string().min(1, "Display name is required"),
  //     system: z.string().min(1, "System is required"),
  //   }),
  styling_metadata: z.object({
    careIcon: z.string().optional(),
  }),
  extra_details: z.string(),
  internal_type: z.enum(InternalType).optional(),
  locations: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
      }),
    )
    .min(1, "At least one location is required"),
  managing_organization: z.string().nullable().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function HealthcareServiceForm({
  facilityId,
  healthcareServiceId,
}: {
  facilityId: string;
  healthcareServiceId?: string;
}) {
  const { t } = useTranslation();
  const isEditMode = Boolean(healthcareServiceId);

  const { data: existingData, isFetching } = useQuery({
    queryKey: ["healthcareService", healthcareServiceId],
    queryFn: query(healthcareServiceApi.retrieveHealthcareService, {
      pathParams: {
        facilityId,
        healthcareServiceId: healthcareServiceId!,
      },
    }),
    enabled: isEditMode,
  });

  if (isEditMode && isFetching) {
    return (
      <Page title={t("edit_healthcare_service")} hideTitleOnPage>
        <div className="container mx-auto max-w-3xl">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-gray-900">
              {t("edit_healthcare_service")}
            </h1>
          </div>
          <div className="flex items-center justify-center rounded-lg border border-gray-200 bg-white p-8">
            <div className="text-center">
              <div className="mb-2 text-sm text-gray-500">
                {t("loading_healthcare_service")}
              </div>
            </div>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <HealthcareServiceFormContent
      facilityId={facilityId}
      healthcareServiceId={healthcareServiceId}
      existingData={existingData}
    />
  );
}

function HealthcareServiceFormContent({
  facilityId,
  healthcareServiceId,
  existingData,
}: {
  facilityId: string;
  healthcareServiceId?: string;
  existingData?: HealthcareServiceReadSpec;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isEditMode = Boolean(healthcareServiceId);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues:
      isEditMode && existingData
        ? {
            name: existingData.name,
            // service_type: existingData.service_type,
            styling_metadata: existingData.styling_metadata || {
              careIcon: undefined,
            },
            extra_details: existingData.extra_details,
            internal_type: existingData.internal_type || undefined,
            locations: existingData.locations.map((loc) => ({
              id: loc.id,
              name: loc.name,
            })),
            managing_organization: existingData.managing_organization?.id,
          }
        : {
            name: "",
            styling_metadata: { careIcon: undefined },
            extra_details: "",
            internal_type: InternalType.scheduling,
            locations: [],
            managing_organization: null,
          },
  });

  const { mutate: createHealthcareService, isPending: isCreating } =
    useMutation({
      mutationFn: mutate(healthcareServiceApi.createHealthcareService, {
        pathParams: {
          facilityId,
        },
      }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["healthcareServices"] });
        queryClient.invalidateQueries({
          queryKey: ["healthcareService", healthcareServiceId],
        });
        toast.success(t("healthcare_service_created_successfully"));
        navigate(`/facility/${facilityId}/settings/healthcare_services`, {
          replace: true,
        });
      },
    });

  const { mutate: updateHealthcareService, isPending: isUpdating } =
    useMutation({
      mutationFn: mutate(healthcareServiceApi.updateHealthcareService, {
        pathParams: {
          facilityId,
          healthcareServiceId: healthcareServiceId || "",
        },
      }),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["healthcareServices"] });
        toast.success(t("healthcare_service_updated_successfully"));
        navigate(
          `/facility/${facilityId}/settings/healthcare_services/${healthcareServiceId}`,
          {
            replace: true,
          },
        );
      },
    });

  const isPending = isCreating || isUpdating;

  function onSubmit(data: FormValues) {
    if (isEditMode && healthcareServiceId) {
      updateHealthcareService({
        ...data,
        facility: facilityId,
        locations: data.locations.map((loc) => loc.id),
        managing_organization: data.managing_organization || null,
      } as HealthcareServiceUpdateSpec);
    } else {
      const payload: HealthcareServiceCreateSpec = {
        ...data,
        facility: facilityId,
        locations: data.locations.map((loc) => loc.id),
        managing_organization: data.managing_organization || null,
      };
      createHealthcareService(payload);
    }
  }

  const isWizard = !isEditMode;
  const serviceName = form.watch("name");
  const selectedLocations = form.watch("locations");
  const selectedInternalType = form.watch("internal_type");

  const serviceTypeOptions = [
    {
      value: InternalType.scheduling,
      label: t("service_type_scheduling_label"),
      hint: t("service_type_scheduling_hint"),
      icon: CalendarDays,
    },
    {
      value: InternalType.lab,
      label: t(InternalType.lab),
      hint: t("service_type_lab_hint"),
      icon: FlaskConical,
    },
    {
      value: InternalType.pharmacy,
      label: t(InternalType.pharmacy),
      hint: t("service_type_pharmacy_hint"),
      icon: Pill,
    },
    {
      value: InternalType.store,
      label: t(InternalType.store),
      hint: t("service_type_store_hint"),
      icon: Package,
    },
  ];

  const handleNextStep = async () => {
    if (step === 1) {
      const ok = await form.trigger(["name", "internal_type"]);
      if (ok) setStep(2);
    } else if (step === 2) {
      const ok = await form.trigger(["locations"]);
      if (ok) setStep(3);
    }
  };

  return (
    <Page
      title={
        isEditMode
          ? t("edit_healthcare_service")
          : t("create_healthcare_service")
      }
      hideTitleOnPage
    >
      <div className="container mx-auto max-w-3xl">
        <div className="mb-6 space-y-3">
          <h1 className="text-2xl font-bold text-slate-900">
            {isEditMode
              ? t("edit_healthcare_service")
              : t("create_healthcare_service")}
          </h1>
          {isWizard && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { num: 1 as const, label: t("service_step_1_title") },
                  { num: 2 as const, label: t("service_step_2_title") },
                  { num: 3 as const, label: t("service_step_3_title") },
                ].map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    disabled={
                      (s.num === 2 && !serviceName.trim()) ||
                      (s.num === 3 &&
                        (!serviceName.trim() || selectedLocations.length === 0))
                    }
                    onClick={() => setStep(s.num)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                      step === s.num
                        ? "border-sky-600 bg-sky-50 text-sky-950"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                        step === s.num
                          ? "bg-sky-600 text-white"
                          : step > s.num
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-700",
                      )}
                    >
                      {step > s.num ? <Check className="size-3.5" /> : s.num}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </button>
                ))}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-sky-600 transition-all duration-200"
                  style={{ width: `${(step / 3) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Basic Information Section */}
            {(!isWizard || step === 1) && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t("basic_information")}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {t("basic_details_of_the_healthcare_service")}
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-base font-semibold text-slate-900">
                          {t("name")}
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder={t("service_name_placeholder")}
                            className="h-12 text-base"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="internal_type"
                    render={({ field }) => (
                      <FormItem className="space-y-3">
                        <FormLabel className="text-base font-semibold text-slate-900">
                          {t("internal_type")}
                        </FormLabel>
                        {isWizard ? (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {serviceTypeOptions.map((opt) => {
                              const Icon = opt.icon;
                              const isSelected = field.value === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => field.onChange(opt.value)}
                                  className={cn(
                                    "flex min-h-[72px] items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-colors",
                                    isSelected
                                      ? "border-sky-600 bg-sky-50 text-slate-950"
                                      : "border-slate-200 bg-white text-slate-900 hover:border-slate-400",
                                  )}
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
                                    <span className="block text-base font-semibold text-slate-950">
                                      {opt.label}
                                    </span>
                                    <span className="mt-0.5 block text-xs leading-snug text-slate-700">
                                      {opt.hint}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <FormControl>
                            <Select
                              onValueChange={field.onChange}
                              value={field.value}
                            >
                              <SelectTrigger ref={field.ref} className="h-11">
                                <SelectValue
                                  placeholder={t("select_internal_type")}
                                />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.values(InternalType).map((type) => (
                                  <SelectItem key={type} value={type}>
                                    {t(type)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </FormControl>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="extra_details"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-base font-semibold text-slate-900">
                          {t("extra_details")} ({t("optional")})
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            className="min-h-[80px] text-base"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            )}

            {/* Locations Section */}
            {(!isWizard || step === 2) && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t("locations")}
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {t("select_locations_for_service")}
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="locations"
                    render={({ field, fieldState }) => (
                      <FormItem>
                        <FormControl>
                          <RequirementsSelector
                            title={t("location_requirements")}
                            description={t("location_requirements_description")}
                            value={field.value.map((location) => ({
                              value: location.id,
                              label: location.name,
                              details: [],
                            }))}
                            onChange={(values) => {
                              field.onChange(
                                values.map((item) => ({
                                  id: item.value,
                                  name: item.label,
                                })),
                              );
                            }}
                            options={[]}
                            isLoading={false}
                            placeholder={t("select_locations")}
                            customSelector={
                              <LocationMultiSelect
                                facilityId={facilityId}
                                value={field.value}
                                onChange={field.onChange}
                              />
                            }
                            triggerBtnClassName={
                              fieldState.error ? "border-red-500" : undefined
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            )}

            {/* Managing Organization Section */}
            {(!isWizard || step === 2) && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t("managing_organization")}{" "}
                      <span className="text-sm font-normal text-slate-500">
                        ({t("optional")})
                      </span>
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {t("select_organization_that_manages_this_service")}
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="managing_organization"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <FacilityOrganizationSelector
                            value={field.value ? [field.value] : null}
                            currentOrganizations={
                              existingData?.managing_organization
                                ? [existingData.managing_organization]
                                : []
                            }
                            onChange={(value) => {
                              field.onChange(value?.[0] || null);
                            }}
                            facilityId={facilityId}
                            singleSelection={true}
                            optional={true}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            )}

            {/* Styling Section */}
            {(!isWizard || step === 3) && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                {isWizard && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-4 space-y-1.5 text-sm text-slate-800">
                    <p className="font-semibold text-slate-950">
                      {serviceName}
                    </p>
                    <p>
                      <span className="font-medium">{t("internal_type")}:</span>{" "}
                      {selectedInternalType
                        ? t(selectedInternalType)
                        : t("service_type_scheduling_label")}
                    </p>
                    <p>
                      <span className="font-medium">{t("locations")}:</span>{" "}
                      {selectedLocations.map((l) => l.name).join(", ")}
                    </p>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {t("styling")}{" "}
                      <span className="text-sm font-normal text-slate-500">
                        ({t("optional")})
                      </span>
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {t("service_customize_ui")}
                    </p>
                  </div>

                  <FormField
                    control={form.control}
                    name="styling_metadata.careIcon"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-base font-semibold text-slate-900">
                          {t("icon")}
                        </FormLabel>
                        <FormControl>
                          <IconPicker
                            value={field.value || ""}
                            onChange={(value) => {
                              form.setValue("styling_metadata", {
                                careIcon: value,
                              });
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-between">
              {isWizard && step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((step - 1) as 1 | 2)}
                  className="h-12 w-full gap-2 text-base sm:w-auto sm:px-6"
                >
                  <ArrowLeft className="size-5" />
                  {t("back")}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    navigate(
                      `/facility/${facilityId}/settings/healthcare_services`,
                    )
                  }
                  className="h-12 w-full text-base sm:w-auto sm:px-6"
                >
                  {t("cancel")}
                </Button>
              )}

              {isWizard && step < 3 ? (
                <Button
                  type="button"
                  onClick={handleNextStep}
                  className="h-12 w-full gap-2 text-base font-semibold sm:w-auto sm:px-6"
                >
                  {t("continue")}
                  <ArrowRight className="size-5" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={isPending || !form.formState.isDirty}
                  className="h-12 w-full gap-2 text-base font-semibold sm:w-auto sm:px-6"
                >
                  <Check className="size-5" />
                  {isPending
                    ? isEditMode
                      ? t("saving")
                      : t("creating")
                    : isEditMode
                      ? t("save")
                      : t("create")}
                </Button>
              )}
            </div>
          </form>
        </Form>
      </div>
    </Page>
  );
}
