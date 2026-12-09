import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Stethoscope,
  User,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { navigate } from "raviger";
import { Dispatch, SetStateAction, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import {
  confirmAttendance,
  getDaysUntilAppointment,
  isAttendanceConfirmed,
} from "@/pages/Patient/utils/appointmentConfirmation";
import { downloadAppointmentPdf } from "@/pages/Patient/utils/appointmentPdf";

import { cn } from "@/lib/utils";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { usePatientContext } from "@/hooks/usePatientUser";

import { PatientAge } from "@/components/Patient/PatientAge";
import { formatAppointmentSlotTime } from "@/pages/Appointments/utils";
import PublicAppointmentApi from "@/types/scheduling/PublicAppointmentApi";
import {
  AppointmentFinalStatuses,
  formatScheduleResourceName,
  PublicAppointment,
} from "@/types/scheduling/schedule";
import mutate from "@/Utils/request/mutate";

function AppointmentDialog({
  appointment,
  open,
  onOpenChange,
  setAppointmentDialogOpen,
}: {
  appointment: PublicAppointment | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setAppointmentDialogOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const patient = usePatientContext();
  const tokenData = patient?.tokenData;
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [, setAttendanceTick] = useState(0);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);
  const handleRescheduleAppointment = (appointment: PublicAppointment) => {
    // TODO: I am pretty sure this is not correct
    navigate(
      `/facility/${appointment.facility.id}/appointments/${appointment.resource.id}/reschedule/${appointment.id}`,
    );
  };
  const { mutate: cancelAppointment, isPending } = useMutation({
    mutationFn: mutate(PublicAppointmentApi.cancelAppointment, {
      headers: {
        Authorization: `Bearer ${tokenData?.token}`,
      },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["appointment", tokenData?.phoneNumber],
      });
      toast.success(t("appointment_cancelled"));
      setAppointmentDialogOpen(false);
    },
  });

  if (!appointment) return <></>;

  const isFinal = AppointmentFinalStatuses.includes(appointment.status);
  const confirmed = isAttendanceConfirmed(appointment.id);
  const daysUntil = getDaysUntilAppointment(appointment.token_slot.start_datetime);
  const qrPayload = JSON.stringify({
    cita: appointment.id,
    paciente: appointment.patient.name,
    centro: appointment.facility.name,
    profesional: formatScheduleResourceName(appointment),
    inicio: appointment.token_slot.start_datetime,
  });
  const statusBadgeClass =
    appointment.status === "cancelled" ||
    appointment.status === "entered_in_error" ||
    appointment.status === "noshow"
      ? "bg-red-50 text-red-700 border-red-200"
      : appointment.status === "fulfilled"
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : "bg-[#e8f6ff] text-[#0068a8] border-[#c2e3f4]";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md gap-0 overflow-hidden rounded-2xl border-slate-200 p-0">
          <DialogHeader className="border-b border-slate-100 bg-white px-6 py-5 text-left">
            <div className="flex items-start justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {t("appointment_details")}
                </DialogTitle>
                <DialogDescription className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="size-3.5 shrink-0 text-slate-400" />
                  <span>{appointment.facility.name}</span>
                </DialogDescription>
              </div>
              <Badge
                variant="outline"
                className={cn("shrink-0 font-semibold", statusBadgeClass)}
              >
                {t(appointment.status)}
              </Badge>
            </div>
          </DialogHeader>

          <div className="max-h-[72vh] space-y-3.5 overflow-y-auto bg-slate-50/70 px-6 py-4">
            {!isFinal && (
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <span className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0068a8]">
                  Pase de cita · Código QR
                </span>
                <div ref={qrRef} className="rounded-lg border border-slate-100 bg-white p-1.5">
                  <QRCodeSVG
                    value={qrPayload}
                    size={112}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#03254c"
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Muestre este código al llegar al centro de salud.
                </p>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0068a8]">
                Tema / Motivo de la cita
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {appointment.note || "Sin tema especificado"}
              </p>
            </div>

            {/* Fecha y hora destacada */}
            <div className="flex items-center gap-3 rounded-xl border border-[#c2e3f4] bg-[#e8f6ff] px-4 py-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#0079c2] text-white">
                <CalendarDays className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0068a8]">
                  Fecha y horario
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Clock className="size-3.5 text-[#0068a8]" />
                  <span>{formatAppointmentSlotTime(appointment)}</span>
                </p>
              </div>
            </div>

            {/* Profesional y paciente */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Stethoscope className="size-3.5 text-[#0079c2]" />
                  <span>
                    {t(`schedulable_resource__${appointment.resource_type}`)}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {formatScheduleResourceName(appointment)}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <User className="size-3.5 text-[#0079c2]" />
                  <span>{t("patient_name")}</span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {appointment.patient.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  <PatientAge patient={appointment.patient} />,{" "}
                  {t(`GENDER__${appointment.patient.gender}`)}
                </p>
              </div>
            </div>

            {!isFinal && (
              <div
                className={cn(
                  "rounded-xl border p-3.5",
                  confirmed
                    ? "border-emerald-200 bg-emerald-50"
                    : daysUntil <= 1
                      ? "border-amber-200 bg-amber-50"
                      : "border-slate-200 bg-white",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p
                      className={cn(
                        "flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide",
                        confirmed
                          ? "text-emerald-700"
                          : daysUntil <= 1
                            ? "text-amber-800"
                            : "text-[#0068a8]",
                      )}
                    >
                      {confirmed && <CheckCircle2 className="size-3.5" />}
                      <span>
                        {confirmed
                          ? "Asistencia confirmada"
                          : daysUntil === 3
                            ? "Aviso 3 días antes"
                            : daysUntil <= 1
                              ? "Confirmación requerida (1 día antes)"
                              : "Confirmación de asistencia"}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600">
                      {confirmed
                        ? "Tu lugar quedó asegurado."
                        : "Si no confirmás tu asistencia 1 día antes, el turno se cancelará automáticamente."}
                    </p>
                  </div>
                  {!confirmed && (
                    <Button
                      type="button"
                      size="sm"
                      className="shrink-0 bg-[#0079c2] text-white hover:bg-[#0068a8]"
                      onClick={() => {
                        confirmAttendance(appointment.id);
                        setAttendanceTick((n) => n + 1);
                        toast.success("Asistencia confirmada correctamente");
                      }}
                    >
                      Confirmar
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-6 py-4">
            {!isFinal && (
              <Button
                type="button"
                variant="outline"
                disabled={downloadingPdf}
                className="mr-auto gap-1.5 bg-white"
                onClick={async () => {
                  setDownloadingPdf(true);
                  try {
                    const start = new Date(
                      appointment.token_slot.start_datetime,
                    );
                    await downloadAppointmentPdf({
                      appointmentId: appointment.id,
                      patientName: appointment.patient.name,
                      facilityName: appointment.facility.name,
                      practitionerName: formatScheduleResourceName(appointment),
                      dateText: start.toLocaleDateString("es", {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      }),
                      timeText: start.toLocaleTimeString("es", {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }),
                      topic: appointment.note,
                      qrContainer: qrRef.current,
                    });
                  } finally {
                    setDownloadingPdf(false);
                  }
                }}
              >
                <Download className="size-4" />
                <span>{downloadingPdf ? "Generando..." : "PDF"}</span>
              </Button>
            )}
            {!isFinal ? (
              <>
                <AlertDialog
                  open={isCancelDialogOpen}
                  onOpenChange={(open) => setIsCancelDialogOpen(open)}
                >
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      type="button"
                      disabled={isPending}
                      className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800"
                      onClick={() => setIsCancelDialogOpen(true)}
                    >
                      <span>{t("cancel")}</span>
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t("are_you_sure")}</AlertDialogTitle>
                      <AlertDialogDescription asChild>
                        <div>
                          <Alert variant="destructive" className="mt-3">
                            <AlertTitle>{t("warning")}</AlertTitle>
                            <AlertDescription>
                              {t(
                                "this_will_permanently_cancel_the_appointment_and_cannot_be_undone",
                                {
                                  date: formatAppointmentSlotTime(appointment),
                                  resource:
                                    formatScheduleResourceName(appointment),
                                  facility: appointment.facility.name,
                                },
                              )}
                            </AlertDescription>
                          </Alert>
                        </div>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel
                        onClick={() => setIsCancelDialogOpen(false)}
                      >
                        {t("cancel")}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        className={cn(
                          buttonVariants({ variant: "destructive" }),
                        )}
                        onClick={() => {
                          cancelAppointment({
                            appointment: appointment.id,
                            patient: appointment.patient.id,
                          });
                          setIsCancelDialogOpen(false);
                        }}
                      >
                        {t("confirm")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                {appointment.status !== "in_consultation" && (
                  <Button
                    type="button"
                    className="bg-[#0079c2] text-white hover:bg-[#0068a8]"
                    onClick={() => handleRescheduleAppointment(appointment)}
                  >
                    <span>{t("reschedule")}</span>
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setAppointmentDialogOpen(false)}
              >
                {t("close")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AppointmentDialog;
