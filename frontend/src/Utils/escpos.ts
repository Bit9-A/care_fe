/**
 * Direct thermal printing (ESC/POS) over Web Serial and Web Bluetooth.
 *
 * The browser print path (see `tokenLabel.tsx`) needs a driver and a print
 * dialog; a reception desk with a 58/80 mm roll printer wants the ticket out
 * with one click. This module renders the same ticket as ESC/POS bytes and
 * sends them straight to the device:
 *
 * - **Serial (COM)**: `navigator.serial`, the usual USB/RS-232 adapter.
 * - **Bluetooth**: `navigator.bluetooth` (BLE), for portable printers.
 *
 * Both APIs are Chromium-only and require a secure context (HTTPS or
 * `localhost`). Everything here is feature-detected so the UI can degrade.
 */

export type ThermalTransport = "serial" | "bluetooth";

export interface ThermalTicket {
  facilityName: string;
  facilityLines: string[];
  categoryName?: string;
  tokenNumber: string;
  patientName?: string;
  resourceTypeLabel?: string;
  resourceLabel: string;
  dateLabel: string;
  qrValue: string;
}

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/**
 * Characters above Latin-1 that CP1252 (ESC t 16) still encodes. Anything
 * else becomes "?", which is what cheap thermal printers can actually render.
 */
const CP1252_EXTRA: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  ƒ: 0x83,
  "„": 0x84,
  "…": 0x85,
  "†": 0x86,
  "‡": 0x87,
  ˆ: 0x88,
  "‰": 0x89,
  Š: 0x8a,
  "‹": 0x8b,
  Œ: 0x8c,
  Ž: 0x8e,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "˜": 0x98,
  "™": 0x99,
  š: 0x9a,
  "›": 0x9b,
  œ: 0x9c,
  ž: 0x9e,
  Ÿ: 0x9f,
};

const encodeText = (text: string): number[] => {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 256) {
      bytes.push(code);
    } else if (CP1252_EXTRA[char] !== undefined) {
      bytes.push(CP1252_EXTRA[char]);
    } else {
      bytes.push(0x3f);
    }
  }
  return bytes;
};

const wrapText = (text: string, width: number): string[] => {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= width) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
        }
        current = word.length > width ? word.slice(0, width) : word;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
};

/** Minimal ESC/POS builder: only the commands a token ticket needs. */
class EscPos {
  private bytes: number[] = [];

  init() {
    this.bytes.push(ESC, 0x40); // ESC @ reset
    this.bytes.push(ESC, 0x74, 16); // ESC t 16 → WPC1252 (acentos)
    return this;
  }

  align(value: "left" | "center" | "right") {
    this.bytes.push(
      ESC,
      0x61,
      value === "center" ? 1 : value === "right" ? 2 : 0,
    );
    return this;
  }

  bold(on: boolean) {
    this.bytes.push(ESC, 0x45, on ? 1 : 0);
    return this;
  }

  /** 1..8 times width and height. */
  size(width: number, height: number) {
    const w = Math.min(Math.max(width, 1), 8) - 1;
    const h = Math.min(Math.max(height, 1), 8) - 1;
    this.bytes.push(GS, 0x21, (w << 4) | h);
    return this;
  }

  text(value: string) {
    this.bytes.push(...encodeText(value));
    return this;
  }

  line(value = "") {
    this.text(value);
    this.bytes.push(LF);
    return this;
  }

  feed(lines = 1) {
    for (let index = 0; index < lines; index += 1) {
      this.bytes.push(LF);
    }
    return this;
  }

  rule(width: number) {
    return this.line("-".repeat(width));
  }

  /** Native QR (GS ( k), model 2). Most 58/80 mm printers understand it. */
  qr(value: string, moduleSize = 6) {
    const data = encodeText(value);
    const size = Math.min(Math.max(moduleSize, 2), 16);
    const command = (fn: number, params: number[]) => {
      // pL/pH count cn + fn + params (not the two length bytes themselves).
      const length = 2 + params.length;
      this.bytes.push(
        GS,
        0x28,
        0x6b,
        length & 0xff,
        (length >> 8) & 0xff,
        0x31,
        fn,
        ...params,
      );
    };

    command(65, [0x32, 0x00]); // model 2
    command(67, [size]); // module size
    command(69, [0x31]); // error correction level M
    command(80, [0x30, data.length & 0xff, (data.length >> 8) & 0xff, ...data]);
    command(81, [0x30]); // print
    return this;
  }

  cut() {
    this.bytes.push(GS, 0x56, 0x42, 0x00); // feed and partial cut
    return this;
  }

  toBytes() {
    return Uint8Array.from(this.bytes);
  }
}

/** Character cells per line at Font A for the two common roll widths. */
export const thermalColumns = (widthMm: 58 | 80) => (widthMm === 58 ? 32 : 48);

/**
 * Renders the ticket as ESC/POS bytes.
 *
 * Layout mirrors the printed roll: facility header, category, the token
 * number twice size, patient and resource lines, then the QR.
 */
export function buildThermalTicket(
  ticket: ThermalTicket,
  widthMm: 58 | 80,
): Uint8Array {
  const columns = thermalColumns(widthMm);
  const printer = new EscPos().init();

  printer.align("center").bold(true).size(2, 2);
  for (const line of wrapText(ticket.facilityName, Math.floor(columns / 2))) {
    printer.line(line);
  }
  printer.size(1, 1).bold(false);
  if (ticket.dateLabel) {
    printer.line(ticket.dateLabel);
  }

  printer.rule(columns);

  if (ticket.categoryName) {
    printer.bold(true);
    for (const line of wrapText(ticket.categoryName.toUpperCase(), columns)) {
      printer.line(line);
    }
    printer.bold(false);
  }

  printer.bold(true).size(3, 3).line(ticket.tokenNumber).size(1, 1).bold(false);
  printer.rule(columns).align("left");

  printer.bold(true).text("Turno: ").bold(false).line(ticket.tokenNumber);

  if (ticket.patientName) {
    printer.bold(true).text("Paciente: ").bold(false);
    const pLines = wrapText(ticket.patientName, Math.max(10, columns - 10));
    printer.line(pLines[0] ?? "");
    for (const extra of pLines.slice(1)) {
      printer.line(extra);
    }
  }

  printer.bold(true).text("Especialista: ").bold(false);
  const rLines = wrapText(ticket.resourceLabel, Math.max(10, columns - 14));
  printer.line(rLines[0] ?? "");
  for (const extra of rLines.slice(1)) {
    printer.line(extra);
  }

  if (ticket.dateLabel) {
    printer.bold(true).text("Fecha: ").bold(false).line(ticket.dateLabel);
  }

  printer.align("center").qr(ticket.qrValue, widthMm === 58 ? 5 : 7);
  printer.feed(2).cut();

  return printer.toBytes();
}

/**
 * Presence of the namespace is not enough: some builds expose `navigator.serial`
 * without the method, and enterprise policies can blank it. Check the entry
 * point the code actually calls.
 */
/** Web Serial/Bluetooth only exist in a secure context (HTTPS or localhost). */
export const isSecureContextAvailable = () =>
  typeof window === "undefined" || window.isSecureContext;

export const canPrintViaSerial = () =>
  isSecureContextAvailable() &&
  typeof navigator !== "undefined" &&
  typeof (navigator as unknown as { serial?: { requestPort?: unknown } }).serial
    ?.requestPort === "function";

export const canPrintViaBluetooth = () =>
  typeof navigator !== "undefined" &&
  typeof (navigator as unknown as { bluetooth?: { requestDevice?: unknown } })
    .bluetooth?.requestDevice === "function";

interface SerialPortLike {
  open: (options: Record<string, unknown>) => Promise<void>;
  close: () => Promise<void>;
  forget?: () => Promise<void>;
  writable: {
    getWriter: () => {
      write: (data: Uint8Array) => Promise<void>;
      releaseLock: () => void;
    };
  };
}

interface SerialApi {
  requestPort: () => Promise<SerialPortLike>;
}

const SERIAL_OPTIONS = {
  baudRate: 9600,
  dataBits: 8,
  stopBits: 1,
  parity: "none",
  flowControl: "none",
};

/**
 * The open port is kept for the session.
 *
 * Reopening a COM port for every ticket is what makes Chrome answer
 * "Failed to open serial port": the previous handle is still settling, or the
 * OS has not released it yet. Keeping one handle open and writing to it is
 * both faster and far less fragile. `pagehide` releases it.
 */
let serialPort: SerialPortLike | null = null;
let serialPortOpen = false;

const serialApi = () => (navigator as unknown as { serial?: SerialApi }).serial;

const isAlreadyOpen = (error: unknown) =>
  error instanceof DOMException && error.name === "InvalidStateError";

const isPortBusy = (error: unknown) =>
  error instanceof DOMException && error.name === "NetworkError";

async function acquireSerialPort(): Promise<SerialPortLike> {
  if (serialPort) {
    return serialPort;
  }
  const serial = serialApi();
  if (!serial) {
    throw new Error("serial-unsupported");
  }
  // Always open the browser's device picker for the first print of the
  // session. Reusing a granted port silently is how you end up printing to a
  // /dev/ttyS* that is not the printer, with no dialog and no error. Chrome
  // remembers the last choice inside its own dialog, so this stays one click.
  serialPort = await serial.requestPort();
  return serialPort;
}

async function ensureSerialOpen(port: SerialPortLike): Promise<void> {
  if (serialPortOpen) {
    return;
  }
  try {
    await port.open(SERIAL_OPTIONS);
    serialPortOpen = true;
  } catch (error) {
    if (isAlreadyOpen(error)) {
      // Left open by an earlier tab or attempt: writing to it is fine.
      serialPortOpen = true;
      return;
    }
    if (isPortBusy(error)) {
      // The OS sometimes needs a moment to release the handle after the
      // device picker closes. One short retry, then surface the real error.
      await new Promise((resolve) => setTimeout(resolve, 600));
      await port.open(SERIAL_OPTIONS);
      serialPortOpen = true;
      return;
    }
    throw error;
  }
}

export async function closeSerialPort(): Promise<void> {
  const port = serialPort;
  serialPort = null;
  serialPortOpen = false;
  if (!port) {
    return;
  }
  try {
    await port.close();
  } catch {
    // Already closed or unplugged: nothing left to release.
  }
}

export async function printViaSerial(bytes: Uint8Array): Promise<void> {
  if (!isSecureContextAvailable()) {
    throw new Error("insecure-context");
  }
  if (!canPrintViaSerial()) {
    throw new Error("serial-unsupported");
  }
  try {
    const port = await acquireSerialPort();
    await ensureSerialOpen(port);
    const writer = port.writable.getWriter();
    try {
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
  } catch (error) {
    // Either the cable went away or the port is held elsewhere. Drop the
    // handle so the next attempt asks for the device again.
    await closeSerialPort();
    throw error;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    void closeSerialPort();
  });
}

/** BLE printers expose one of these service/characteristic pairs. */
const BLUETOOTH_PRINTERS = [
  {
    service: "000018f0-0000-1000-8000-00805f9b34fb",
    characteristic: "00002af1-0000-1000-8000-00805f9b34fb",
  },
  {
    service: "0000ff00-0000-1000-8000-00805f9b34fb",
    characteristic: "0000ff02-0000-1000-8000-00805f9b34fb",
  },
  {
    service: "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
    characteristic: "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
  },
];

interface BluetoothCharacteristicLike {
  writeValue: (value: Uint8Array) => Promise<void>;
  writeValueWithoutResponse?: (value: Uint8Array) => Promise<void>;
}

export async function printViaBluetooth(bytes: Uint8Array): Promise<void> {
  if (!isSecureContextAvailable()) {
    throw new Error("insecure-context");
  }
  if (!canPrintViaBluetooth()) {
    throw new Error("bluetooth-unsupported");
  }
  const bluetooth = (
    navigator as unknown as {
      bluetooth: {
        requestDevice: (options: Record<string, unknown>) => Promise<{
          gatt?: {
            connect: () => Promise<{
              getPrimaryService: (uuid: string) => Promise<{
                getCharacteristic: (
                  uuid: string,
                ) => Promise<BluetoothCharacteristicLike>;
              }>;
              disconnect: () => void;
            }>;
          };
        }>;
      };
    }
  ).bluetooth;

  const device = await bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLUETOOTH_PRINTERS.map((entry) => entry.service),
  });

  if (!device.gatt) {
    throw new Error("bluetooth-printer-not-found");
  }

  const server = await device.gatt.connect();
  try {
    let characteristic: BluetoothCharacteristicLike | undefined;
    for (const entry of BLUETOOTH_PRINTERS) {
      try {
        const service = await server.getPrimaryService(entry.service);
        characteristic = await service.getCharacteristic(entry.characteristic);
        break;
      } catch {
        // Try the next known printer profile.
      }
    }

    if (!characteristic) {
      throw new Error("bluetooth-printer-not-supported");
    }

    // BLE writes are small; 100-byte chunks work with every printer seen so far.
    const chunkSize = 100;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const chunk = bytes.slice(offset, offset + chunkSize);
      if (characteristic.writeValueWithoutResponse) {
        await characteristic.writeValueWithoutResponse(chunk);
      } else {
        await characteristic.writeValue(chunk);
      }
    }
  } finally {
    server.disconnect();
  }
}

/** Maps transport failures to translation keys the UI can show. */
export const thermalErrorKey = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  if (message === "serial-unsupported")
    return "thermal_print_unsupported_serial";
  if (message === "bluetooth-unsupported")
    return "thermal_print_unsupported_bluetooth";
  if (
    message === "bluetooth-printer-not-supported" ||
    message === "bluetooth-printer-not-found"
  ) {
    return "thermal_print_unknown_printer";
  }
  if (error instanceof DOMException && error.name === "NotFoundError") {
    return "thermal_print_cancelled";
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    return "thermal_print_cancelled";
  }
  if (error instanceof DOMException && error.name === "NetworkError") {
    return "thermal_print_port_busy";
  }
  if (error instanceof DOMException && error.name === "SecurityError") {
    return "thermal_print_blocked";
  }
  return "thermal_print_failed";
};
