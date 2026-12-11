import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isWithinInterval, startOfDay } from "date-fns";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { navigate, useQueryParams } from "raviger";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

import CareIcon from "@/CAREUI/icons/CareIcon";
import Calendar from "@/CAREUI/interactive/Calendar";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

import { Avatar } from "@/components/Common/Avatar";
import Loading from "@/components/Common/Loading";

import { usePatientContext } from "@/hooks/usePatientUser";

import mutate from "@/Utils/request/mutate";
import query, { callApi } from "@/Utils/request/query";
import {
  dateQueryString,
  formatName,
  getMonthStartAndEnd,
  goBack,
} from "@/Utils/utils";
import { TokenSlotButton } from "@/pages/Appointments/BookAppointment/AppointmentSlotPicker";
import { groupSlotsByAvailability } from "@/pages/Appointments/utils";
import publicFacilityApi from "@/types/facility/publicFacilityApi";
import PublicAppointmentApi from "@/types/scheduling/PublicAppointmentApi";
import {
  PublicAppointment,
  SchedulableResourceType,
  TokenSlot,
} from "@/types/scheduling/schedule";
import scheduleApis from "@/types/scheduling/scheduleApi";

interface AppointmentsProps {
  facilityId: string;
  staffId: string;
  appointmentId?: string;
}

export function ScheduleAppointment(props: AppointmentsProps) {
  const { t } = useTranslation();
  const { facilityId, staffId, appointmentId } = props;
  const [{ service, auto }] = useQueryParams();
  const isAutoAssigned = auto === "1" && !appointmentId;
  const [step, setStep] = useState<"day" | "slot">("day");
  const [rescheduleConfirmOpen, setRescheduleConfirmOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedSlot, setSelectedSlot] = useState<TokenSlot>();
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();

  const patientUserContext = usePatientContext();
  const tokenData = patientUserContext?.tokenData;

  if (!staffId) {
    toast.error(t("staff_username_not_found"));
    navigate(`/facility/${facilityId}`);
  } else if (!tokenData) {
    toast.error(t("phone_number_not_found"));
    navigate(`/facility/${facilityId}/appointments/${staffId}/otp/send`);
  }

  const { data: appointmentData } = useQuery({
    queryKey: ["appointment", tokenData?.phoneNumber],
    queryFn: query(PublicAppointmentApi.getAppointments, {
      headers: { Authorization: `Bearer ${tokenData?.token}` },
    }),
    enabled: !!appointmentId && !!tokenData?.token,
  });

  const appointment = appointmentData?.results.find(
    (appointment) => appointment.id === appointmentId,
  );

  useEffect(() => {
    if (appointment) {
      setReason(appointment.note);
    }
  }, [appointment]);

  const { data: facilityResponse, error: facilityError } = useQuery({
    queryKey: ["facility", facilityId],
    queryFn: query(publicFacilityApi.getAny, {
      pathParams: { id: facilityId },
      silent: true,
    }),
  });

  if (facilityError) {
    toast.error(t("error_fetching_facility_data"));
  }

  const { data: userData, error: userError } = useQuery({
    queryKey: ["user", facilityId, staffId],
    queryFn: query(
      scheduleApis.appointments.getPublicScheduleableFacilityUser,
      {
        pathParams: { facility_id: facilityId, user_id: staffId },
      },
    ),
    enabled: !!facilityId && !!staffId,
  });

  if (userError) {
    toast.error(t("error_fetching_user_data"));
  }

  const slotsQuery = useQuery({
    queryKey: ["slots", facilityId, staffId, selectedDate],
    queryFn: query(PublicAppointmentApi.getSlotsForDay, {
      body: {
        facility: facilityId,
        resource_type: SchedulableResourceType.Practitioner,
        resource_id: staffId,
        day: dateQueryString(selectedDate),
      },
      headers: {
        Authorization: `Bearer ${tokenData.token}`,
      },
      silent: true,
    }),
    select: (data: { results: TokenSlot[] }) => {
      return data.results.filter((slot) => {
        // Filter out slots that are happening right now
        const isCurrentlyActive = isWithinInterval(new Date(), {
          start: slot.start_datetime,
          end: slot.end_datetime,
        });

        // Filter out the current appointment's slot when rescheduling
        const isCurrentAppointmentSlot =
          appointment && slot.id === appointment.token_slot.id;

        return !isCurrentlyActive && !isCurrentAppointmentSlot;
      });
    },
    enabled: !!selectedDate && !!tokenData.token,
  });

  if (slotsQuery.error) {
    if (
      slotsQuery.error.cause?.errors &&
      Array.isArray(slotsQuery.error.cause.errors) &&
      slotsQuery.error.cause.errors[0][0] === "Resource is not schedulable"
    ) {
      toast.error(t("user_not_available_for_appointments"));
    } else {
      toast.error(t("error_fetching_slots_data"));
    }
  }

  const { mutate: createAppointment, isPending: isCreatingAppointment } =
    useMutation({
      mutationFn: mutate(PublicAppointmentApi.createAppointment, {
        pathParams: { id: selectedSlot?.id || "" },
        headers: {
          Authorization: `Bearer ${tokenData.token}`,
        },
      }),
      onSuccess: (data: PublicAppointment) => {
        toast.success(t("appointment_created_success"));
        queryClient.invalidateQueries({
          queryKey: [
            ["patients", tokenData.phoneNumber],
            ["appointment", tokenData.phoneNumber],
          ],
        });
        navigate(`/facility/${facilityId}/appointments/${data.id}/success`, {
          replace: true,
        });
      },
    });

  const { mutate: cancelAppointment, isPending: isCancellingAppointment } =
    useMutation({
      mutationFn: mutate(PublicAppointmentApi.cancelAppointment, {
        headers: {
          Authorization: `Bearer ${tokenData.token}`,
        },
      }),
      onSuccess: (appointment: PublicAppointment) => {
        toast.success(t("appointment_cancelled"));
        queryClient.invalidateQueries({
          queryKey: ["appointment", tokenData.phoneNumber],
        });
        createAppointment({
          note: service
            ? reason.trim()
              ? `[${service}] ${reason.trim()}`
              : service
            : reason.trim(),
          patient: appointment.patient.id,
        });
      },
    });

  const handleRescheduleAppointment = (appointment: PublicAppointment) => {
    cancelAppointment({
      appointment: appointment.id,
      patient: appointment.patient.id,
    });
  };

  useEffect(() => {
    setSelectedSlot(undefined);
  }, [selectedDate]);

  const todayStart = startOfDay(new Date());

  const monthAvailabilityQuery = useQuery({
    queryKey: [
      "month-availability",
      facilityId,
      staffId,
      selectedMonth.getFullYear(),
      selectedMonth.getMonth(),
    ],
    enabled: !!facilityId && !!staffId && !!tokenData?.token,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { start, end } = getMonthStartAndEnd(selectedMonth);
      const dates: Date[] = [];
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const copy = new Date(d);
        if (startOfDay(copy) >= todayStart) {
          dates.push(copy);
        }
      }

      const map: Record<string, number> = {};
      const chunkSize = 6;
      for (let i = 0; i < dates.length; i += chunkSize) {
        const chunk = dates.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map(async (date) => {
            const dayKey = dateQueryString(date);
            try {
              const res = await callApi(PublicAppointmentApi.getSlotsForDay, {
                body: {
                  facility: facilityId,
                  resource_type: SchedulableResourceType.Practitioner,
                  resource_id: staffId,
                  day: dayKey,
                },
                headers: {
                  Authorization: `Bearer ${tokenData.token}`,
                },
                signal,
              });
              const openCount = (res.results ?? []).filter(
                (slot) => slot.allocated < slot.availability.tokens_per_slot,
              ).length;
              return [dayKey, openCount] as const;
            } catch {
              return [dayKey, 0] as const;
            }
          }),
        );
        for (const [k, count] of results) {
          map[k] = count;
        }
      }
      return map;
    },
  });

  const renderDay = (date: Date) => {
    const isSelected = date.toDateString() === selectedDate?.toDateString();
    const isPast = startOfDay(date) < todayStart;
    const dayKey = dateQueryString(date);
    const availCount = monthAvailabilityQuery.data?.[dayKey];
    const hasNoSlots = !isPast && availCount === 0;
    const isDisabled = isPast || hasNoSlots;

    return (
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => {
          setSelectedDate(date);
          setSelectedSlot(undefined);
          setStep("slot");
        }}
        title={
          hasNoSlots
            ? "Sin cupos disponibles"
            : availCount && availCount > 0
              ? `${availCount} horarios disponibles`
              : undefined
        }
        className={cn(
          "flex h-full min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl border text-base font-semibold transition-colors sm:min-h-16 md:min-h-20 md:text-lg",
          isPast
            ? "cursor-not-allowed border-transparent bg-slate-50 text-slate-300"
            : hasNoSlots
              ? "cursor-not-allowed border-red-200 bg-red-50 text-red-600"
              : isSelected
                ? "border-[#0079c2] bg-[#0079c2] text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-900 hover:border-[#0079c2] hover:bg-[#e8f6ff] hover:text-[#0068a8]",
        )}
      >
        <span>{date.getDate()}</span>
        {!isPast && availCount !== undefined && (
          <span
            className={cn(
              "text-[10px] font-semibold leading-none",
              hasNoSlots
                ? "text-red-500"
                : isSelected
                  ? "text-white/90"
                  : "text-emerald-700",
            )}
          >
            {hasNoSlots ? "Sin cupo" : `${availCount} disp.`}
          </span>
        )}
      </button>
    );
  };

  if (!userData) {
    return <Loading />;
  }

  const formattedSelectedDate = selectedDate.toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      <div className="container mx-auto max-w-5xl px-4 py-6 sm:py-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Button
            variant="outline"
            className="gap-2 bg-white"
            onClick={() => goBack(`/facility/${facilityId}`)}
          >
            <ArrowLeft className="size-4" />
            <span>{t("back")}</span>
          </Button>
          <span className="text-xs font-medium text-slate-500">
            {facilityResponse?.name}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Doctor / Service summary */}
          <aside className="lg:col-span-4">
            <Card className="overflow-hidden border-slate-200 bg-white p-5 shadow-xs lg:sticky lg:top-6">
              {isAutoAssigned ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#e8f6ff] text-[#0079c2]">
                      <ShieldCheck className="size-7" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#0068a8]">
                        Tema de la cita
                      </span>
                      <h1 className="truncate text-lg font-bold text-slate-900">
                        {service || "Consulta médica"}
                      </h1>
                    </div>
                  </div>
                  {facilityResponse?.name && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="size-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{facilityResponse.name}</span>
                    </p>
                  )}
                  <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                    El especialista se asignará automáticamente al confirmar tu
                    cita para garantizar atención equitativa.
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-4 lg:flex-col lg:items-start">
                  <Avatar
                    imageUrl={userData.profile_picture_url}
                    name={formatName(userData, true)}
                    className="size-16 shrink-0 rounded-2xl lg:size-20"
                  />
                  <div className="min-w-0 flex-1">
                    <h1 className="truncate text-lg font-bold text-slate-900">
                      {formatName(userData)}
                    </h1>
                    <p className="text-sm font-medium text-[#0068a8]">
                      {userData.user_type ? t(userData.user_type) : ""}
                    </p>
                    {facilityResponse?.name && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="size-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{facilityResponse.name}</span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {selectedSlot && (
                <div className="mt-5 rounded-xl border border-[#c2e3f4] bg-[#e8f6ff] p-3.5 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#0068a8]">
                    Horario elegido
                  </p>
                  <p className="mt-1 font-semibold capitalize text-slate-900">
                    {formattedSelectedDate}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-bold text-[#0068a8]">
                    <Clock className="size-4" />
                    <span>
                      {new Date(selectedSlot.start_datetime).toLocaleTimeString(
                        "es",
                        { hour: "2-digit", minute: "2-digit", hour12: false },
                      )}
                    </span>
                  </p>
                </div>
              )}
            </Card>
          </aside>

          {/* Guided steps */}
          <div className="space-y-5 lg:col-span-8">
            <div className="space-y-3">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {appointmentId
                  ? `${t("reschedule_appointment_with")} ${formatName(userData)}`
                  : isAutoAssigned
                    ? `Agendar cita · ${service || "Consulta"}`
                    : `${t("book_an_appointment_with")} ${formatName(userData)}`}
              </h2>

              {/* Stepper */}
              <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
                <button
                  type="button"
                  onClick={() => setStep("day")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors",
                    step === "day"
                      ? "bg-[#0079c2] text-white"
                      : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
                  )}
                >
                  {step === "slot" ? (
                    <Check className="size-3.5" />
                  ) : (
                    <span>1.</span>
                  )}
                  <span>Elegir día</span>
                </button>
                <span className="text-slate-300">›</span>
                <button
                  type="button"
                  disabled={
                    monthAvailabilityQuery.data?.[
                      dateQueryString(selectedDate)
                    ] === 0
                  }
                  onClick={() => setStep("slot")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors",
                    step === "slot"
                      ? "bg-[#0079c2] text-white"
                      : "bg-slate-200 text-slate-700 hover:bg-slate-300 disabled:opacity-50",
                  )}
                >
                  <span>2.</span>
                  <span>Elegir horario</span>
                </button>
              </div>
            </div>

            {step === "day" ? (
              <Card className="border-slate-200 bg-white p-4 shadow-xs sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="size-5 text-[#0079c2]" />
                    <h3 className="text-base font-bold text-slate-900">
                      Paso 1 · Elige el día de tu cita
                    </h3>
                  </div>
                  {monthAvailabilityQuery.isLoading && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0068a8]">
                      <Loader2 className="size-3.5 animate-spin" />
                      Consultando cupos del mes...
                    </span>
                  )}
                </div>

                <Calendar
                  month={selectedMonth}
                  onMonthChange={setSelectedMonth}
                  renderDay={renderDay}
                  setSelectedDate={setSelectedDate}
                  highlightToday={false}
                />

                <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded border border-slate-300 bg-white" />
                    Con cupos disponibles
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded border border-red-200 bg-red-50" />
                    Sin cupos (bloqueado)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded bg-[#0079c2]" />
                    Día seleccionado
                  </span>
                </div>
              </Card>
            ) : (
              <>
                <Card className="border-slate-200 bg-white p-4 shadow-xs sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Clock className="size-5 text-[#0079c2]" />
                        <h3 className="text-base font-bold text-slate-900">
                          Paso 2 · Elige el horario disponible
                        </h3>
                      </div>
                      <p className="mt-0.5 text-sm font-medium capitalize text-[#0068a8]">
                        {formattedSelectedDate}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 bg-white"
                      onClick={() => setStep("day")}
                    >
                      <CalendarDays className="size-4" />
                      <span>Cambiar día</span>
                    </Button>
                  </div>

                  {slotsQuery.isLoading || slotsQuery.isFetching ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                      {Array.from({ length: 8 }).map((_, idx) => (
                        <Skeleton key={idx} className="h-14 w-full rounded-lg" />
                      ))}
                    </div>
                  ) : slotsQuery.data && slotsQuery.data.length > 0 ? (
                    <div className="space-y-5">
                      {groupSlotsByAvailability(slotsQuery.data).map(
                        ({ availability, slots }) => (
                          <div key={availability.name}>
                            <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              {availability.name === "Default Availability"
                                ? t("default_availability")
                                : availability.name}
                            </h4>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                              {slots.map((slot) => (
                                <TokenSlotButton
                                  key={slot.id}
                                  slot={slot}
                                  availability={availability}
                                  selectedSlotId={selectedSlot?.id}
                                  onClick={() =>
                                    setSelectedSlot({ ...slot, availability })
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
                      <p className="text-sm font-semibold text-red-700">
                        {t("no_slots_available")}
                      </p>
                      <p className="mt-1 text-xs text-red-600">
                        Volvé al calendario para elegir otro día con cupos.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3 border-red-200 bg-white text-red-700 hover:bg-red-100"
                        onClick={() => setStep("day")}
                      >
                        Elegir otro día
                      </Button>
                    </div>
                  )}
                </Card>

                <Card className="border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                  <Label
                    htmlFor="appointment-reason"
                    className="mb-2 block text-sm font-bold text-slate-900"
                  >
                    {t("note")}{" "}
                    <span className="font-normal text-slate-500">
                      (opcional)
                    </span>
                  </Label>
                  <Textarea
                    id="appointment-reason"
                    placeholder={t("appointment_note")}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    className="resize-none bg-slate-50 focus:bg-white"
                  />
                </Card>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Sticky bottom action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)] backdrop-blur-xs">
        <div className="container mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="min-w-0 text-sm">
            {selectedSlot ? (
              <>
                <p className="truncate font-semibold capitalize text-slate-900">
                  {formattedSelectedDate}
                </p>
                <p className="text-xs font-medium text-[#0068a8]">
                  Inicio:{" "}
                  {new Date(selectedSlot.start_datetime).toLocaleTimeString(
                    "es",
                    { hour: "2-digit", minute: "2-digit", hour12: false },
                  )}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500 sm:text-sm">
                Seleccioná un horario disponible para continuar
              </p>
            )}
          </div>

          {step === "day" ? (
            <Button
              size="lg"
              disabled={
                monthAvailabilityQuery.data?.[dateQueryString(selectedDate)] ===
                0
              }
              className="shrink-0 bg-[#0079c2] text-white hover:bg-[#0068a8] disabled:bg-slate-200 disabled:text-slate-500"
              onClick={() => setStep("slot")}
            >
              <span>Ver horarios</span>
              <CareIcon icon="l-arrow-right" className="ml-1.5 size-4" />
            </Button>
          ) : (
            appointment?.status !== "in_consultation" && (
              <Button
                size="lg"
                disabled={
                  !selectedSlot?.id ||
                  isCreatingAppointment ||
                  isCancellingAppointment
                }
                className="shrink-0 bg-[#0079c2] text-white hover:bg-[#0068a8] disabled:bg-slate-200 disabled:text-slate-500"
                onClick={() => {
                  if (!selectedSlot?.id) return;
                  if (appointmentId && appointment) {
                    setRescheduleConfirmOpen(true);
                  } else {
                    navigate(
                      `/facility/${facilityId}/appointments/${staffId}/patient-select`,
                      {
                        query: {
                          slotId: selectedSlot.id,
                          reason: service
                            ? reason.trim()
                              ? `[${service}] ${reason.trim()}`
                              : service
                            : reason.trim(),
                        },
                      },
                    );
                  }
                }}
              >
                {(isCreatingAppointment || isCancellingAppointment) && (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                )}
                <span>
                  {appointmentId ? t("reschedule_appointment") : t("continue")}
                </span>
                <CareIcon icon="l-arrow-right" className="ml-1.5 size-4" />
              </Button>
            )
          )}
        </div>
      </div>

      <AlertDialog
        open={rescheduleConfirmOpen}
        onOpenChange={setRescheduleConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Reprogramar esta cita?</AlertDialogTitle>
            <AlertDialogDescription>
              Se cancelará tu cita anterior y se reservará el nuevo horario{" "}
              <strong className="capitalize text-slate-900">
                {formattedSelectedDate}
              </strong>
              {selectedSlot && (
                <>
                  {" "}
                  a las{" "}
                  <strong className="text-slate-900">
                    {new Date(selectedSlot.start_datetime).toLocaleTimeString(
                      "es",
                      { hour: "2-digit", minute: "2-digit", hour12: false },
                    )}
                  </strong>
                </>
              )}
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isCreatingAppointment || isCancellingAppointment}
            >
              Volver
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isCreatingAppointment || isCancellingAppointment}
              className="bg-[#0079c2] text-white hover:bg-[#0068a8]"
              onClick={(e) => {
                e.preventDefault();
                if (appointment) {
                  handleRescheduleAppointment(appointment);
                }
              }}
            >
              {isCreatingAppointment || isCancellingAppointment
                ? "Reprogramando..."
                : "Sí, reprogramar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
