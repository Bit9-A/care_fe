import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Download } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { navigate } from "raviger";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { downloadAppointmentPdf } from "@/pages/Patient/utils/appointmentPdf";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { Button } from "@/components/ui/button";
import Loading from "@/components/Common/Loading";

import { usePatientContext } from "@/hooks/usePatientUser";

import query from "@/Utils/request/query";
import { formatName } from "@/Utils/utils";
import PublicAppointmentApi from "@/types/scheduling/PublicAppointmentApi";
import { getUserFromLocalStorage } from "@/types/scheduling/schedule";

export function AppointmentSuccess(props: { appointmentId: string }) {
  const { appointmentId } = props;
  const { t } = useTranslation();

  const patientUserContext = usePatientContext();
  const tokenData = patientUserContext?.tokenData;
  const qrRef = useRef<HTMLDivElement>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const userData = getUserFromLocalStorage();

  const { data, isLoading, error } = useQuery({
    queryKey: ["appointment", tokenData.phoneNumber],
    queryFn: query(PublicAppointmentApi.getAppointments, {
      headers: {
        Authorization: `Bearer ${tokenData.token}`,
      },
    }),
    enabled: !!tokenData.token,
  });

  if (error) {
    toast.error(t("appointment_not_found"));
  }

  const appointmentData = data?.results.find(
    (appointment) => appointment.id === appointmentId,
  );

  if (isLoading || !appointmentData) {
    return <Loading />;
  }

  const appointmentTime = appointmentData.token_slot.start_datetime;
  const appointmentDate = format(appointmentTime, "do MMMM");
  const appointmentTimeSlot = format(appointmentTime, "hh:mm a");

  const qrPayload = JSON.stringify({
    cita: appointmentData.id,
    paciente: appointmentData.patient.name,
    centro: appointmentData.facility?.name,
    profesional: formatName(userData),
    inicio: appointmentTime,
  });

  return (
    <div className="mx-auto p-4 max-w-3xl space-y-8">
      <div className="bg-secondary-100/50 rounded-2xl shadow-xs p-8 border border-secondary-300 text-center">
        <div className="inline-flex items-center justify-center size-16 rounded-full bg-green-100 mb-4">
          <CareIcon icon="l-check" className="size-8 text-green-600" />
        </div>

        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {t("appointment_booking_success")}
        </h1>
        <p className="text-sm text-gray-600">
          Recibirás un aviso <strong>3 días antes</strong> y deberás{" "}
          <strong>confirmar tu asistencia 1 día antes</strong> para no perder el
          turno.
        </p>
      </div>

      <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <span className="text-xs font-bold uppercase tracking-wider text-[#0068a8] mb-3">
          Pase de cita · Código QR
        </span>
        <div ref={qrRef} className="rounded-xl border border-slate-200 bg-white p-3">
          <QRCodeSVG
            value={qrPayload}
            size={176}
            level="M"
            bgColor="#ffffff"
            fgColor="#03254c"
          />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Presenta este código QR al llegar al centro de salud.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-6 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-sm font-medium text-gray-500 mb-1">
            Especialista asignado:
          </h2>
          <p className="text-lg font-medium">{formatName(userData)}</p>
        </div>

        <div>
          <h2 className="text-sm font-medium text-gray-500 mb-1">
            {t("patient")}:
          </h2>
          <p className="text-lg font-medium">{appointmentData?.patient.name}</p>
        </div>

        <div>
          <h2 className="text-sm font-medium text-gray-500 mb-1">
            {t("date")}:
          </h2>
          <p className="text-lg font-medium">{appointmentDate}</p>
        </div>

        <div>
          <h2 className="text-sm font-medium text-gray-500 mb-1">
            {t("time")}:
          </h2>
          <p className="text-lg font-medium">{appointmentTimeSlot}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-left space-y-1">
          <p className="text-gray-900">
            {formatName(userData)} {t("doc_will_visit_patient")}
          </p>
          <p className="text-sm text-gray-600">{t("thank_you_for_choosing")}</p>
        </div>
        <div className="flex w-full sm:w-auto flex-col sm:flex-row gap-2.5">
          <Button
            size="lg"
            variant="outline"
            disabled={downloadingPdf}
            className="gap-2 bg-white"
            onClick={async () => {
              setDownloadingPdf(true);
              try {
                await downloadAppointmentPdf({
                  appointmentId: appointmentData.id,
                  patientName: appointmentData.patient.name,
                  facilityName: appointmentData.facility?.name ?? "",
                  practitionerName: formatName(userData),
                  dateText: appointmentDate,
                  timeText: appointmentTimeSlot,
                  topic: appointmentData.note,
                  qrContainer: qrRef.current,
                });
              } finally {
                setDownloadingPdf(false);
              }
            }}
          >
            <Download className="size-4" />
            <span>{downloadingPdf ? "Generando PDF..." : "Descargar PDF"}</span>
          </Button>
          <Button
            size="lg"
            className="w-full sm:w-auto bg-[#0079c2] text-white hover:bg-[#0068a8]"
            onClick={() => navigate("/patient/home")}
          >
            Ver mis citas
          </Button>
        </div>
      </div>
    </div>
  );
}
