import jsPDF from "jspdf";

export interface AppointmentPdfInput {
  appointmentId: string;
  patientName: string;
  facilityName: string;
  practitionerName: string;
  dateText: string;
  timeText: string;
  topic?: string;
  qrContainer?: HTMLElement | null;
}

async function svgElementToPngDataUrl(
  svg: SVGSVGElement,
  size = 320,
): Promise<string> {
  const xml = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadImageAsDataUrl(src: string): Promise<string> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 128;
    canvas.height = img.naturalHeight || 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

export async function downloadAppointmentPdf(
  input: AppointmentPdfInput,
): Promise<void> {
  const w = 110;
  const h = 162;
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [w, h],
    compress: true,
  });

  // Soft SPNS surface background
  doc.setFillColor(244, 247, 251);
  doc.rect(0, 0, w, h, "F");

  // Header band (#03254c) + #3a9bd0 accent line
  doc.setFillColor(3, 37, 76);
  doc.rect(0, 0, w, 25, "F");
  doc.setFillColor(58, 155, 208);
  doc.rect(0, 25, w, 1.5, "F");

  // SPNS Logo in white badge
  const logoUrl = await loadImageAsDataUrl("/images/logo-spns.png");
  if (logoUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(8, 5.5, 14, 14, 2.5, 2.5, "F");
    doc.addImage(logoUrl, "PNG", 9.2, 6.7, 11.6, 11.6);
  }

  const textX = logoUrl ? 26 : 9;
  doc.setTextColor(125, 211, 252);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("SPNS · TÁCHIRA", textX, 11);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text("Pase de Cita Médica", textX, 17.5);

  // Main white ticket card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(7, 31, w - 14, 112, 3, 3, "FD");

  // Highlighted date & time pill
  doc.setFillColor(232, 246, 255);
  doc.setDrawColor(186, 230, 253);
  doc.roundedRect(12, 35, w - 24, 13, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(0, 104, 168);
  doc.text("FECHA Y HORARIO", 15, 39.5);
  doc.setFontSize(10);
  doc.setTextColor(3, 37, 76);
  doc.text(`${input.dateText} · ${input.timeText}`, 15, 45);

  let y = 55;
  const rows: Array<[string, string]> = [
    ["Paciente", input.patientName],
    ["Centro de salud", input.facilityName],
    ["Especialista asignado", input.practitionerName],
    ["Tema / Motivo", input.topic?.trim() || "Sin tema especificado"],
  ];

  for (const [label, value] of rows) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), 12, y);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(value, w - 24);
    doc.text(wrapped.slice(0, 2), 12, y + 4.2);
    y += 9.5 + (Math.min(wrapped.length, 2) - 1) * 3.8;

    doc.setDrawColor(241, 245, 249);
    doc.line(12, y - 1.5, w - 12, y - 1.5);
  }

  // QR Code block
  const svg = input.qrContainer?.querySelector("svg");
  if (svg) {
    const pngUrl = await svgElementToPngDataUrl(svg);
    if (pngUrl) {
      const qrSize = 35;
      const qrX = (w - qrSize) / 2;
      doc.addImage(pngUrl, "PNG", qrX, y + 2, qrSize, qrSize);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(0, 104, 168);
      doc.text(
        `CÓDIGO: ${input.appointmentId.slice(0, 8).toUpperCase()}`,
        w / 2,
        y + qrSize + 6.5,
        { align: "center" },
      );
    }
  }

  // Bottom reminder pill
  doc.setFillColor(232, 246, 255);
  doc.roundedRect(7, 147, w - 14, 10, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(0, 104, 168);
  doc.text(
    "Aviso 3 días antes · Confirmar asistencia 1 día antes",
    w / 2,
    153.2,
    { align: "center" },
  );

  doc.save(`cita-${input.appointmentId.slice(0, 8)}.pdf`);
}
