import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { BellRing, CheckCircle2 } from "lucide-react";
import { Link, navigate } from "raviger";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { CardListSkeleton } from "@/components/Common/SkeletonLoading";

import { usePatientContext } from "@/hooks/usePatientUser";

import mutate from "@/Utils/request/mutate";
import query from "@/Utils/request/query";
import PublicAppointmentApi from "@/types/scheduling/PublicAppointmentApi";
import {
  APPOINTMENT_STATUS_COLORS,
  AppointmentFinalStatuses,
  PublicAppointment,
  formatScheduleResourceName,
} from "@/types/scheduling/schedule";

import {
  confirmAttendance,
  getDaysUntilAppointment,
  isAttendanceConfirmed,
  shouldAutoCancelUnconfirmed,
} from "./utils/appointmentConfirmation";
import AppointmentDialog from "./components/AppointmentDialog";

function PatientPortalIndex() {
  const { t } = useTranslation();

  const [selectedAppointment, setSelectedAppointment] = useState<
    PublicAppointment | undefined
  >();
  const [appointmentDialogOpen, setAppointmentDialogOpen] = useState(false);
  const [, setAttendanceTick] = useState(0);
  const autoCancelledRef = useRef<Set<string>>(new Set());
  const queryClient = useQueryClient();

  const patient = usePatientContext();
  const selectedPatient = patient?.selectedPatient;
  const tokenData = patient?.tokenData;

  if (!tokenData) {
    navigate("/login");
  }

  const { data: appointmentsData, isLoading } = useQuery({
    queryKey: ["appointment", tokenData?.phoneNumber],
    queryFn: query(PublicAppointmentApi.getAppointments, {
      headers: {
        Authorization: `Bearer ${tokenData?.token}`,
      },
    }),
    enabled: !!tokenData?.token,
  });

  const { mutate: autoCancelAppointment } = useMutation({
    mutationFn: mutate(PublicAppointmentApi.cancelAppointment, {
      headers: {
        Authorization: `Bearer ${tokenData?.token}`,
      },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["appointment", tokenData?.phoneNumber],
      });
      toast.warning(
        "Cita cancelada automáticamente por no confirmar asistencia a tiempo.",
      );
    },
  });

  useEffect(() => {
    if (!appointmentsData?.results || !selectedPatient?.id) return;
    for (const appt of appointmentsData.results) {
      if (
        appt.patient.id === selectedPatient.id &&
        !AppointmentFinalStatuses.includes(appt.status) &&
        !autoCancelledRef.current.has(appt.id) &&
        shouldAutoCancelUnconfirmed(
          appt.id,
          appt.token_slot.start_datetime,
          appt.booked_on,
        )
      ) {
        autoCancelledRef.current.add(appt.id);
        autoCancelAppointment({
          appointment: appt.id,
          patient: appt.patient.id,
        });
      }
    }
  }, [appointmentsData?.results, selectedPatient?.id, autoCancelAppointment]);

  if (isLoading) {
    return (
      <div>
        <div className="flex justify-between w-full mb-8">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 mt-4">
          <CardListSkeleton count={6} />
        </div>
      </div>
    );
  }

  const appointments = appointmentsData?.results
    .filter((appointment) => appointment?.patient.id == selectedPatient?.id)
    .sort(
      (a, b) =>
        new Date(a.token_slot.start_datetime).getTime() -
        new Date(b.token_slot.start_datetime).getTime(),
    );

  const pastAppointments = appointments?.filter((appointment) =>
    dayjs().isAfter(dayjs(appointment.token_slot.start_datetime)),
  );

  const scheduledAppointments = appointments?.filter((appointment) =>
    dayjs().isBefore(dayjs(appointment.token_slot.start_datetime)),
  );

  const getAppointmentCard = (appointment: PublicAppointment) => {
    const appointmentTime = dayjs(appointment.token_slot.start_datetime);
    const appointmentDate = appointmentTime.format("DD MMMM YYYY");
    const appointmentTimeSlot = appointmentTime.format("hh:mm a");
    return (
      <Card key={appointment.id} className="shadow-sm overflow-hidden">
        <CardHeader className="px-6 pb-3 bg-secondary-200 flex flex-col md:flex-row justify-between">
          <CardTitle>
            <div className="flex flex-col">
              <span className="text-xs font-medium">
                {t(appointment.resource_type, { count: 1 })}:{" "}
              </span>
              <span className="text-sm">
                {formatScheduleResourceName(appointment)}
              </span>
              {appointment.note && (
                <span className="mt-0.5 text-xs font-medium text-[#0068a8]">
                  Tema: {appointment.note}
                </span>
              )}
            </div>
          </CardTitle>
          <Button
            variant="secondary"
            className="border border-secondary-400"
            onClick={() => {
              setSelectedAppointment(appointment);
              setAppointmentDialogOpen(true);
            }}
          >
            <span>{t("view_details")}</span>
          </Button>
        </CardHeader>

        <CardContent className="mt-2 pt-2 px-6 pb-3">
          <div className="flex flex-col md:flex-row gap-4 justify-between">
            <div className="flex flex-row gap-3 justify-between md:flex-row md:flex-grow md:mr-6">
              <div className="flex flex-col gap-0 items-start md:flex-grow md:mr-4">
                <span className="text-xs font-medium">{t("location")}: </span>
                <span className="text-sm">
                  <Link href={`/facility/${appointment.facility.id}`}>
                    <span className="text-sm underline underline-offset-2 hover:cursor-pointer">
                      {appointment.facility?.name}
                    </span>
                  </Link>
                </span>
              </div>
              <div className="flex flex-col gap-0 items-start md:flex-none">
                <span className="text-xs font-medium">{t("status")}: </span>
                <span>
                  <Badge
                    variant={APPOINTMENT_STATUS_COLORS[appointment.status]}
                  >
                    {t(appointment.status)}
                  </Badge>
                </span>
              </div>
            </div>
            <div className="flex flex-row gap-3 justify-between md:flex-none">
              <div className="flex flex-col gap-0 items-start">
                <span className="text-xs font-medium">{t("date")}: </span>
                <span className="text-sm">{appointmentDate}</span>
              </div>
              <div className="flex flex-col gap-0 items-start">
                <span className="text-xs font-medium">{t("time_slot")}: </span>
                <span className="text-sm">{appointmentTimeSlot}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  const getAppointmentCardContent = (
    appointments: PublicAppointment[] | undefined,
  ) => {
    return (
      <div className="grid gap-4 mb-2">
        {appointments && appointments.length > 0 ? (
          appointments.map((appointment) => getAppointmentCard(appointment))
        ) : (
          <div className="col-span-full text-center bg-white shadow-sm rounded p-4 font-medium">
            {t("no_appointments")}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <AppointmentDialog
        setAppointmentDialogOpen={setAppointmentDialogOpen}
        appointment={selectedAppointment}
        open={appointmentDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedAppointment(undefined);
          }
          setAppointmentDialogOpen(open);
        }}
      />
      <div className="container mx-auto mt-2">
        <div className="flex justify-between w-full">
          <span className="text-xl font-bold">{t("appointments")}</span>
          <Button variant="primary_gradient" className="sticky right-0" asChild>
            <Link href="/facilities">
              <span>{t("book_appointment")}</span>
            </Link>
          </Button>
        </div>

        {scheduledAppointments
          ?.filter((appt) => !AppointmentFinalStatuses.includes(appt.status))
          .map((appt) => {
            const days = getDaysUntilAppointment(appt.token_slot.start_datetime);
            const confirmed = isAttendanceConfirmed(appt.id);
            if (days > 3 || days < 0) return null;

            return (
              <div
                key={`reminder-${appt.id}`}
                className={
                  confirmed
                    ? "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"
                    : days <= 1
                      ? "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
                      : "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#bae6fd] bg-[#e8f6ff] p-4"
                }
              >
                <div className="flex items-start gap-3">
                  {confirmed ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700" />
                  ) : (
                    <BellRing
                      className={
                        days <= 1
                          ? "mt-0.5 size-5 shrink-0 text-amber-700"
                          : "mt-0.5 size-5 shrink-0 text-[#0079c2]"
                      }
                    />
                  )}
                  <div className="text-sm">
                    <p className="font-bold text-slate-900">
                      {confirmed
                        ? `Asistencia confirmada · ${formatScheduleResourceName(appt)}`
                        : days <= 1
                          ? `Confirmación requerida (1 día antes) · ${formatScheduleResourceName(appt)}`
                          : `Aviso ${days} días antes · ${formatScheduleResourceName(appt)}`}
                    </p>
                    <p className="text-xs text-slate-600">
                      {confirmed
                        ? `${dayjs(appt.token_slot.start_datetime).format("DD/MM/YYYY hh:mm a")} · Tu lugar está asegurado.`
                        : days <= 1
                          ? `${dayjs(appt.token_slot.start_datetime).format("DD/MM/YYYY hh:mm a")} · Confirmá tu asistencia o se cancelará automáticamente.`
                          : `${dayjs(appt.token_slot.start_datetime).format("DD/MM/YYYY hh:mm a")} · Recordá confirmar asistencia 1 día antes.`}
                    </p>
                  </div>
                </div>
                {!confirmed && (
                  <Button
                    size="sm"
                    className="bg-[#0079c2] text-white hover:bg-[#0068a8]"
                    onClick={() => {
                      confirmAttendance(appt.id);
                      setAttendanceTick((n) => n + 1);
                      toast.success("Asistencia confirmada correctamente");
                    }}
                  >
                    Confirmar asistencia
                  </Button>
                )}
              </div>
            );
          })}

        <Tabs defaultValue="scheduled" className="mt-4">
          <TabsList>
            <TabsTrigger value="scheduled">{t("scheduled")}</TabsTrigger>
            <TabsTrigger value="history">{t("history")}</TabsTrigger>
          </TabsList>
          <TabsContent value="scheduled">
            {getAppointmentCardContent(scheduledAppointments)}
          </TabsContent>
          <TabsContent value="history">
            {getAppointmentCardContent(pastAppointments)}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

export default PatientPortalIndex;
