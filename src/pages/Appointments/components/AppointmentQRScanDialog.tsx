import {
  CalendarDays,
  Loader2,
  Printer,
  Send,
  Smartphone,
  User,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import GenericQRScanDialog from "@/components/Scan/GenericQRScanDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import useCurrentFacility from "@/pages/Facility/utils/useCurrentFacility";
import { downloadAppointmentPdf } from "@/pages/Patient/utils/appointmentPdf";
import {
  AppointmentRead,
  formatScheduleResourceName,
} from "@/types/scheduling/schedule";
import scheduleApis from "@/types/scheduling/scheduleApi";
import {
  renderTokenNumber,
  TokenGenerate,
  TokenRead,
} from "@/types/tokens/token/token";
import tokenCategoryApis from "@/types/tokens/tokenCategory/tokenCategoryApi";
import {
  buildThermalTicket,
  printViaBluetooth,
  printViaSerial,
  thermalErrorKey,
  ThermalTicket,
  ThermalTransport,
} from "@/Utils/escpos";
import { formatLocalDate } from "@/Utils/intl";
import { callApi } from "@/Utils/request/query";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  facilityId: string;
}

function extractAppointmentId(raw: string): string {
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed.cita === "string") {
      return parsed.cita;
    }
  } catch {
    // Hardware scanners with Spanish keyboard layout type `'` instead of `-`
    // and mangle JSON punctuation, so extract any UUID-like token directly.
  }

  const uuidMatch = trimmed.match(
    /[0-9a-f]{8}[-'/_ ][0-9a-f]{4}[-'/_ ][0-9a-f]{4}[-'/_ ][0-9a-f]{4}[-'/_ ][0-9a-f]{12}/i,
  );
  if (uuidMatch) {
    return uuidMatch[0].replace(/['/_ ]/g, "-").toLowerCase();
  }

  return trimmed;
}

export function AppointmentQRScanDialog({
  open,
  onOpenChange,
  facilityId,
}: Props) {
  const { t } = useTranslation();
  const { facility } = useCurrentFacility();
  const [loading, setLoading] = useState(false);
  const [scannedAppointment, setScannedAppointment] =
    useState<AppointmentRead | null>(null);
  const [qrContainer, setQrContainer] = useState<HTMLDivElement | null>(null);
  const [sendingDigital, setSendingDigital] = useState(false);
  const [printing, setPrinting] = useState(false);

  /**
   * Tickets impresos antes del cambio llevan el id del paciente en el QR.
   * Si el código no es una cita, se busca la cita más cercana de ese paciente.
   */
  const findAppointmentByPatient = async (patientId: string) => {
    // El listado exige `resource_type`, así que se consultan los tres tipos.
    const matches: AppointmentRead[] = [];
    for (const resourceType of [
      "practitioner",
      "healthcare_service",
      "location",
    ]) {
      try {
        const page = await callApi(scheduleApis.appointments.list, {
          pathParams: { facilityId },
          queryParams: {
            patient: patientId,
            resource_type: resourceType,
            limit: 20,
          },
        });
        matches.push(...(page?.results ?? []));
      } catch {
        // Sin citas de ese tipo: seguimos con el siguiente.
      }
    }
    if (!matches.length) {
      return null;
    }
    const now = Date.now();
    return matches.sort(
      (a, b) =>
        Math.abs(new Date(a.token_slot.start_datetime).getTime() - now) -
        Math.abs(new Date(b.token_slot.start_datetime).getTime() - now),
    )[0];
  };

  const handleScanSuccess = async (raw: string) => {
    setLoading(true);
    try {
      let appt: AppointmentRead | null = null;
      try {
        appt = await callApi(scheduleApis.appointments.retrieve, {
          pathParams: { facilityId, id: raw },
        });
      } catch {
        appt = await findAppointmentByPatient(raw);
      }
      if (!appt) {
        toast.error(`No se encontró ninguna cita con ese código QR. (${raw})`);
        return;
      }
      setScannedAppointment(appt);
    } catch {
      toast.error(`No se encontró ninguna cita con ese código QR. (${raw})`);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Crea el turno si la cita todavía no tiene uno y devuelve el turno.
   * La categoría por defecto del recurso es la que se usa.
   */
  const ensureToken = async (): Promise<TokenRead | null> => {
    if (!scannedAppointment) return null;
    if (scannedAppointment.token) return scannedAppointment.token;

    const categories = await callApi(tokenCategoryApis.list, {
      pathParams: { facility_id: facilityId },
      queryParams: { resource_type: scannedAppointment.resource_type },
    });
    const list = categories?.results ?? [];
    // Categoría por defecto, si no la que coincide con el nombre del servicio
    // de la agenda ("Consulta de Medicina General" → "Medicina General").
    const scheduleName = (
      scannedAppointment.token_slot.availability?.schedule?.name ?? ""
    )
      .replace(/^consulta (de )?/i, "")
      .trim()
      .toLowerCase();
    const category =
      list.find((item) => item.default) ??
      list.find((item) => item.name.trim().toLowerCase() === scheduleName) ??
      list.find(
        (item) =>
          scheduleName.length > 0 &&
          (scheduleName.includes(item.name.trim().toLowerCase()) ||
            item.name.trim().toLowerCase().includes(scheduleName)),
      ) ??
      list[0];
    if (!category) {
      toast.error(
        "No hay categorías de turno configuradas para este servicio.",
      );
      return null;
    }

    await callApi(scheduleApis.appointments.generateToken, {
      pathParams: { facilityId, id: scannedAppointment.id },
      body: { category: category.id } as TokenGenerate,
    });
    // `generateToken` devuelve la cita sin los campos extendidos, así que se
    // vuelve a leer completa para tener turno, cola y paciente actualizados.
    const updated = await callApi(scheduleApis.appointments.retrieve, {
      pathParams: { facilityId, id: scannedAppointment.id },
    });
    setScannedAppointment(updated);
    return updated.token ?? null;
  };

  /** Imprime el turno directo a la térmica de 80 mm (COM o Bluetooth). */
  const handlePrintToken = async (transport: ThermalTransport) => {
    if (!scannedAppointment) return;
    setPrinting(true);
    try {
      const token = await ensureToken();
      if (!token) return;

      const start = new Date(scannedAppointment.token_slot.start_datetime);
      const ticket: ThermalTicket = {
        facilityName: facility?.name ?? scannedAppointment.facility.name,
        facilityLines: [facility?.address, facility?.phone_number].filter(
          (line): line is string => Boolean(line),
        ),
        categoryName: token.category?.name,
        tokenNumber: renderTokenNumber(token),
        patientName: scannedAppointment.patient.name,
        resourceTypeLabel: t(
          `schedulable_resource__${scannedAppointment.resource_type}`,
        ),
        resourceLabel: formatScheduleResourceName(scannedAppointment),
        dateLabel: start.toLocaleString("es", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }),
        qrValue: JSON.stringify({
          tokenId: token.id,
          queueId: token.queue?.id,
        }),
      };

      const bytes = buildThermalTicket(ticket, 80);
      if (transport === "serial") {
        await printViaSerial(bytes);
      } else {
        await printViaBluetooth(bytes);
      }
      toast.success(t("thermal_print_ok", { number: ticket.tokenNumber }));
    } catch (error) {
      toast.error(t(thermalErrorKey(error)));
    } finally {
      setPrinting(false);
    }
  };

  const handleSendDigital = async () => {
    if (!scannedAppointment) return;
    setSendingDigital(true);
    try {
      const start = new Date(scannedAppointment.token_slot.start_datetime);
      const dateText = start.toLocaleDateString("es", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
      const timeText = start.toLocaleTimeString("es", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const practitioner = formatScheduleResourceName(scannedAppointment);

      await downloadAppointmentPdf({
        appointmentId: scannedAppointment.id,
        patientName: scannedAppointment.patient.name,
        facilityName: facility?.name ?? scannedAppointment.facility.name,
        practitionerName: practitioner,
        dateText,
        timeText,
        topic: scannedAppointment.note,
        qrContainer,
      });

      const phone = scannedAppointment.patient.phone_number?.replace(/\D/g, "");
      if (phone) {
        const tokenText = scannedAppointment.token
          ? `Turno ${renderTokenNumber(scannedAppointment.token)} · `
          : "";
        const msg = encodeURIComponent(
          `Hola ${scannedAppointment.patient.name}, su cita en ${
            facility?.name ?? scannedAppointment.facility.name
          } (${tokenText}${dateText} ${timeText}) con ${practitioner} está confirmada.`,
        );
        window.open(`https://wa.me/${phone}?text=${msg}`, "_blank", "noopener");
      }
      toast.success("Comprobante digital generado");
    } finally {
      setSendingDigital(false);
    }
  };

  return (
    <>
      <GenericQRScanDialog
        open={open}
        onOpenChange={onOpenChange}
        onScanSuccess={handleScanSuccess}
        extractValue={extractAppointmentId}
        title={t("scan_appointment_qr")}
        inputLabel={t("appointment_code_or_qr")}
        inputPlaceholder={t("appointment_code_placeholder")}
        scanningMessage={t("appointment_qr_hint")}
      />

      <Dialog
        open={loading || Boolean(scannedAppointment)}
        onOpenChange={(next) => {
          if (!next) setScannedAppointment(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-8">
              <Loader2 className="size-7 animate-spin text-[#0079c2]" />
              <p className="text-sm font-medium text-slate-600">
                {t("searching_appointment")}
              </p>
            </div>
          ) : (
            scannedAppointment && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-lg font-bold text-slate-900">
                    {t("appointment_verified")}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500">
                    {t("deliver_token_question")}
                  </DialogDescription>
                </DialogHeader>

                <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <User className="size-4 text-[#0079c2]" />
                    <span>{scannedAppointment.patient.name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <CalendarDays className="size-4 text-slate-400" />
                    <span>
                      {formatLocalDate(
                        scannedAppointment.token_slot.start_datetime,
                        {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        },
                      )}{" "}
                      · {formatScheduleResourceName(scannedAppointment)}
                    </span>
                  </div>
                  {scannedAppointment.token && (
                    <div className="inline-block rounded-lg bg-[#e8f6ff] px-3 py-1 text-xs font-bold text-[#0068a8]">
                      {t("token")} {renderTokenNumber(scannedAppointment.token)}
                    </div>
                  )}
                </div>

                {/* Hidden QR container for PDF generation */}
                <div ref={setQrContainer} className="sr-only">
                  <QRCodeSVG
                    value={JSON.stringify({
                      cita: scannedAppointment.id,
                      paciente: scannedAppointment.patient.name,
                      centro: scannedAppointment.facility.name,
                    })}
                    size={160}
                  />
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={printing}
                        className="w-full justify-center gap-2 border-[#0079c2] text-[#0068a8] hover:bg-[#e8f6ff]"
                      >
                        {printing ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Printer className="size-4" />
                        )}
                        <span>
                          {printing
                            ? t("generating_token")
                            : scannedAppointment.token
                              ? t("print_token")
                              : t("create_token_and_print")}
                        </span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                      <DropdownMenuLabel className="font-normal text-gray-600">
                        {t("thermal_80_title")}
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => handlePrintToken("serial")}
                      >
                        {t("thermal_serial_80")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => handlePrintToken("bluetooth")}
                      >
                        {t("thermal_bluetooth_80")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    type="button"
                    disabled={sendingDigital}
                    className="gap-2 bg-[#0079c2] text-white hover:bg-[#0068a8]"
                    onClick={handleSendDigital}
                  >
                    {scannedAppointment.patient.phone_number ? (
                      <Send className="size-4" />
                    ) : (
                      <Smartphone className="size-4" />
                    )}
                    <span>
                      {sendingDigital ? t("generating") : t("send_digital")}
                    </span>
                  </Button>
                </div>
              </>
            )
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
