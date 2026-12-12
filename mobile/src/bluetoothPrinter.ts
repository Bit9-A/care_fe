export interface BtPrinterDevice {
  name: string;
  address: string;
  type?: string;
}

export interface BtTicketPayload {
  facility: string;
  date: string;
  turnCode: string;
  patientName: string;
  practitionerName: string;
  appointmentCode?: string;
  qrPayload?: string;
}

const BT_PRINTER_STORAGE_KEY = "sigmed_kiosk_bt_printer_v1";

interface NativeBtPrinterBridge {
  isSupported?: () => boolean;
  hasPermission?: () => boolean;
  requestPermission?: () => void;
  listBondedDevices?: () => string;
  printEscPosBase64?: (address: string, base64Payload: string) => string;
  printEscPosBase64Async?: (
    requestId: string,
    address: string,
    base64Payload: string,
  ) => void;
}

function getBridge(): NativeBtPrinterBridge | null {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as { SigmedBtPrinter?: NativeBtPrinterBridge })
      .SigmedBtPrinter ?? null
  );
}

export function isBtPrinterSupported(): boolean {
  try {
    return Boolean(getBridge()?.isSupported?.());
  } catch {
    return false;
  }
}

export function hasBtPrinterPermission(): boolean {
  try {
    return Boolean(getBridge()?.hasPermission?.());
  } catch {
    return false;
  }
}

export function requestBtPrinterPermission(): void {
  try {
    getBridge()?.requestPermission?.();
  } catch {
    // ignore
  }
}

export function listPairedBtPrinters(): BtPrinterDevice[] {
  try {
    const raw = getBridge()?.listBondedDevices?.();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as BtPrinterDevice[]) : [];
  } catch {
    return [];
  }
}

export function loadSavedBtPrinter(): BtPrinterDevice | null {
  try {
    const raw = localStorage.getItem(BT_PRINTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BtPrinterDevice>;
    if (!parsed.address) return null;
    return {
      name: parsed.name || parsed.address,
      address: parsed.address,
    };
  } catch {
    return null;
  }
}

export function saveBtPrinter(device: BtPrinterDevice | null): void {
  try {
    if (device) {
      localStorage.setItem(BT_PRINTER_STORAGE_KEY, JSON.stringify(device));
    } else {
      localStorage.removeItem(BT_PRINTER_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

function toAsciiClean(text: string): string {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .trim();
}

export function buildEscPosTicketBase64(ticket: BtTicketPayload): string {
  const bytes: number[] = [];
  const pushText = (txt: string) => {
    const clean = toAsciiClean(txt);
    for (let i = 0; i < clean.length; i += 1) {
      bytes.push(clean.charCodeAt(i));
    }
    bytes.push(0x0a);
  };

  // ESC @ (Reset)
  bytes.push(0x1b, 0x40);

  // Align center
  bytes.push(0x1b, 0x61, 0x01);
  // Bold on
  bytes.push(0x1b, 0x45, 0x01);
  pushText("SIGMED TACHIRA");
  bytes.push(0x1b, 0x45, 0x00);
  pushText(ticket.facility || "Centro de Salud");
  pushText(ticket.date);
  pushText("--------------------------------");

  // Double height & double width + bold for turn code
  bytes.push(0x1b, 0x45, 0x01);
  bytes.push(0x1d, 0x21, 0x11);
  pushText(ticket.turnCode);
  bytes.push(0x1d, 0x21, 0x00);
  bytes.push(0x1b, 0x45, 0x00);
  pushText("--------------------------------");

  // Align left
  bytes.push(0x1b, 0x61, 0x00);
  pushText(`Paciente: ${ticket.patientName}`);
  pushText(`Especialista: ${ticket.practitionerName}`);
  if (ticket.appointmentCode) {
    pushText(`Ref: ${ticket.appointmentCode}`);
  }
  pushText("");

  // Align center footer
  bytes.push(0x1b, 0x61, 0x01);

  // Native ESC/POS QR code (GS ( k) when payload is provided
  if (ticket.qrPayload) {
    const qrBytes = Array.from(new TextEncoder().encode(ticket.qrPayload));
    const storeLen = qrBytes.length + 3;
    const pL = storeLen & 0xff;
    const pH = (storeLen >> 8) & 0xff;
    // Model 2
    bytes.push(0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
    // Module size (6)
    bytes.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06);
    // Error correction level M (49)
    bytes.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31);
    // Store data
    bytes.push(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...qrBytes);
    // Print QR
    bytes.push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);
    bytes.push(0x0a);
  }

  pushText("Espere su llamado en pantalla");
  bytes.push(0x0a, 0x0a, 0x0a, 0x0a);

  // Partial cut (safe no-op on printers without cutter)
  bytes.push(0x1d, 0x56, 0x42, 0x00);

  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function printEscPosViaBluetooth(
  address: string,
  ticket: BtTicketPayload,
): void {
  const bridge = getBridge();
  if (!bridge?.printEscPosBase64) {
    throw new Error("Impresión Bluetooth no disponible en este dispositivo.");
  }
  const payload = buildEscPosTicketBase64(ticket);
  const res = bridge.printEscPosBase64(address, payload);
  if (res && res.startsWith("ERROR:")) {
    throw new Error(res.slice(6));
  }
}

export function printEscPosViaBluetoothAsync(
  address: string,
  ticket: BtTicketPayload,
): Promise<void> {
  const bridge = getBridge();
  if (!bridge) {
    return Promise.reject(
      new Error("Impresión Bluetooth no disponible en este dispositivo."),
    );
  }
  if (!bridge.printEscPosBase64Async) {
    try {
      printEscPosViaBluetooth(address, ticket);
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  const requestId = `bt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const payload = buildEscPosTicketBase64(ticket);

  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener("sigmed-bt-print-result", onResult);
      reject(
        new Error(
          "Tiempo agotado al conectar con la impresora Bluetooth. Verifique que esté encendida y vinculada.",
        ),
      );
    }, 30000);

    const onResult = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          requestId?: string;
          ok?: boolean;
          error?: string;
        }>
      ).detail;
      if (!detail || detail.requestId !== requestId) return;
      window.clearTimeout(timer);
      window.removeEventListener("sigmed-bt-print-result", onResult);
      if (detail.ok) {
        resolve();
      } else {
        reject(
          new Error(
            detail.error || "No se pudo imprimir en la impresora Bluetooth.",
          ),
        );
      }
    };

    window.addEventListener("sigmed-bt-print-result", onResult);
    bridge.printEscPosBase64Async!(requestId, address, payload);
  });
}
