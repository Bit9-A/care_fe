import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { QRCodeSVG } from "qrcode.react";

import ParticleField from "./components/ParticleField";

import {
  api,
  isDemo,
  normalizeCedula,
  type Appointment,
  type Facility,
  type KioskConfirmResult,
  type Patient,
  type Practitioner,
  type Slot,
  type SpecialtyGroup,
} from "./api";
import { useQueuePosition, type QueueNotice } from "./hooks/useQueuePosition";
import { IS_KIOSK, KIOSK_IDLE_MS, KIOSK_PRINT_URL } from "./config";
import {
  type BtPrinterDevice,
  hasBtPrinterPermission,
  isBtPrinterSupported,
  listPairedBtPrinters,
  loadSavedBtPrinter,
  printEscPosViaBluetoothAsync,
  requestBtPrinterPermission,
  saveBtPrinter,
} from "./bluetoothPrinter";
import {
  clearBiometricCredentials,
  getCurrentLocation,
  haversineKm,
  isBiometricReady,
  loginWithBiometricPrompt,
  notifyNow,
  saveBiometricCredentials,
  scheduleAppointmentReminders,
} from "./native";

type Screen = "login" | "home" | "book" | "detail" | "history";

function useSecretTap(onUnlock: () => void, tapsRequired = 5) {
  const countRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  return useCallback(() => {
    countRef.current += 1;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (countRef.current >= tapsRequired) {
      countRef.current = 0;
      onUnlock();
      return;
    }
    timerRef.current = window.setTimeout(() => {
      countRef.current = 0;
    }, 1800);
  }, [onUnlock, tapsRequired]);
}

function BtPrinterConfigModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState<BtPrinterDevice | null>(() =>
    loadSavedBtPrinter(),
  );
  const [devices, setDevices] = useState<BtPrinterDevice[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSaved(loadSavedBtPrinter());
    setStatus("");
    setError("");
  }, [open]);

  if (!open) return null;

  const supported = isBtPrinterSupported();

  const handleScan = () => {
    setError("");
    setStatus("");
    if (!supported) {
      setError("La impresión Bluetooth directa solo está disponible en la app Android.");
      return;
    }
    if (!hasBtPrinterPermission()) {
      requestBtPrinterPermission();
      setStatus("Autorice el permiso de Bluetooth y toque Buscar nuevamente.");
      return;
    }
    try {
      const list = listPairedBtPrinters();
      setDevices(list);
      if (list.length === 0) {
        setStatus(
          "No se encontraron dispositivos Bluetooth vinculados. Vincule la impresora primero en Ajustes de Android.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron listar los dispositivos Bluetooth.",
      );
    }
  };

  const handleSelect = (dev: BtPrinterDevice) => {
    saveBtPrinter(dev);
    setSaved(dev);
    setError("");
    setStatus(`Impresora configurada: ${dev.name}`);
  };

  const handleTest = async () => {
    if (!saved || busy) return;
    setBusy(true);
    setError("");
    setStatus("Conectando con la impresora...");
    try {
      await printEscPosViaBluetoothAsync(saved.address, {
        facility: "SIGMED Táchira · Prueba",
        date: longDate(new Date().toISOString()),
        turnCode: "PRB-001",
        patientName: "Paciente de Prueba",
        practitionerName: "Impresión Directa Bluetooth",
      });
      setStatus("Ticket de prueba enviado a la impresora.");
    } catch (err) {
      setStatus("");
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo imprimir en la impresora Bluetooth.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    saveBtPrinter(null);
    setSaved(null);
    setStatus("Impresora desvinculada. Se usará la impresión estándar.");
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Configurar impresora Bluetooth"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(3, 37, 76, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        className="login-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 440, width: "100%", maxHeight: "88vh", overflowY: "auto" }}
      >
        <div className="login-top" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Impresora térmica Bluetooth</h2>
          <button type="button" className="back-pill" onClick={onClose}>
            Cerrar
          </button>
        </div>

        <p className="field-hint" style={{ marginTop: 0 }}>
          {saved
            ? `Activa: ${saved.name} (${saved.address})`
            : "Ninguna impresora configurada."}
        </p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleScan}
          >
            Buscar impresoras Bluetooth
          </button>
          {saved && (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void handleTest()}
              >
                {busy ? "Imprimiendo..." : "Probar impresión"}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={handleClear}
              >
                Quitar impresora
              </button>
            </>
          )}
        </div>

        {status && (
          <p className="field-hint" style={{ color: "#0369a1", fontWeight: 600 }}>
            {status}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {devices.length > 0 && (
          <div className="demo" style={{ marginTop: 10 }}>
            {devices.map((dev) => (
              <button
                key={dev.address}
                type="button"
                className="demo-patient"
                onClick={() => handleSelect(dev)}
              >
                <span>{dev.name}</span>
                <small>
                  {dev.address}
                  {dev.type === "LE" ? " · BLE (no compatible)" : ""}
                  {saved?.address === dev.address ? " · Activa" : ""}
                </small>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const dayLabel = (date: Date) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  const text = date.toLocaleDateString("es-VE", { weekday: "short", day: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const longDate = (iso: string) => {
  const text = new Date(iso).toLocaleDateString("es-VE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const isToday = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
};

const daysUntil = (iso: string) => {
  const target = new Date(iso);
  const now = new Date();
  const a = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a.getTime() - b.getTime()) / 86_400_000);
};

function Spinner() {
  return <span className="spinner" aria-hidden="true" />;
}

function IconChevronLeft() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function IconChevronRight() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function Logo() {
  return (
    <div className="brand">
      <img src="/logo.png" alt="SIGMED Táchira" className="brand-logo" />
      <div>
        <strong>SIGMED</strong>
        <span>Táchira</span>
      </div>
    </div>
  );
}

function DemoLogin({ onLogin }: { onLogin: (patient: Patient) => void }) {
  const [letter, setLetter] = useState("V");
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoPatients, setDemoPatients] = useState<Patient[]>([]);

  useEffect(() => {
    void api.patients().then(setDemoPatients);
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;

    const digits = number.replace(/\D/g, "");
    if (digits.length < 6 || digits.length > 9) {
      setError(
        "Escriba un número de cédula válido (entre 6 y 9 dígitos, solo números).",
      );
      return;
    }

    setError("");
    setLoading(true);
    try {
      const patient = await api.patientByCedula(`${letter}-${digits}`);
      if (!patient) {
        setError(
          "No encontramos esa cédula. Puede tocar uno de los pacientes de prueba abajo.",
        );
        return;
      }
      onLogin(patient);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-backdrop">
      <div className="login-shell">
        <form className="login-card" onSubmit={submit} noValidate>
          <header className="login-header">
            <img src="/logo.png" alt="Logo SIGMED Táchira" className="login-logo" />
            <h1>Sus citas, en su dispositivo</h1>
            <p>
              Consulte, agende y confirme su asistencia en pocos pasos. Sin
              filas ni llamadas.
            </p>
          </header>

          <label className="field">
            <span>Cédula de identidad</span>
            <div className={`cedula ${error ? "cedula--error" : ""}`}>
              <select
                value={letter}
                onChange={(e) => setLetter(e.target.value)}
                aria-label="Nacionalidad"
                disabled={loading}
              >
                <option value="V">V</option>
                <option value="E">E</option>
              </select>
              <input
                inputMode="numeric"
                placeholder="Ej. 22345678"
                value={number}
                disabled={loading}
                aria-invalid={Boolean(error)}
                onChange={(e) => {
                  setNumber(e.target.value);
                  if (error) setError("");
                }}
                aria-label="Número de cédula"
              />
            </div>
            <small className="field-hint">
              Solo números, sin puntos ni espacios.
            </small>
          </label>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button className="btn btn--primary" type="submit" disabled={loading}>
            {loading ? (
              <>
                <Spinner />
                <span>Verificando...</span>
              </>
            ) : (
              <span>Continuar</span>
            )}
          </button>

          <div className="demo">
            <p>Acceso rápido · Pacientes de prueba</p>
            {demoPatients.map((patient) => (
              <button
                key={patient.id}
                type="button"
                className="demo-patient"
                disabled={loading}
                onClick={() => onLogin(patient)}
              >
                <span>{patient.name}</span>
                <small>{patient.cedula}</small>
              </button>
            ))}
          </div>
        </form>

        <p className="login-footer">MPPS · IVSS · Dirección de Salud Regional</p>
      </div>
    </main>
  );
}

type KioskStep = "welcome" | "qr" | "nationality" | "cedula" | "pin" | "pick";

function NumericKeypad({
  onDigit,
  onBackspace,
  onClear,
  disabled,
}: {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  disabled?: boolean;
}) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  return (
    <div className="keypad" role="group" aria-label="Teclado numérico">
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          className="keypad-btn"
          disabled={disabled}
          onClick={() => onDigit(k)}
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        className="keypad-btn keypad-btn--muted"
        disabled={disabled}
        onClick={onClear}
      >
        Borrar
      </button>
      <button
        type="button"
        className="keypad-btn"
        disabled={disabled}
        onClick={() => onDigit("0")}
      >
        0
      </button>
      <button
        type="button"
        className="keypad-btn keypad-btn--muted"
        disabled={disabled}
        onClick={onBackspace}
        aria-label="Retroceder"
      >
        ⌫
      </button>
    </div>
  );
}

function KioskLogin({
  onLogin,
  onQrLogin,
}: {
  onLogin: (patient: Patient) => void;
  onQrLogin: (patient: Patient, appointment: Appointment | null) => void;
}) {
  const [step, setStep] = useState<KioskStep>("welcome");
  const [letter, setLetter] = useState<"V" | "E">("V");
  const [cedulaDigits, setCedulaDigits] = useState("");
  const [pin, setPin] = useState("");
  const [qrInput, setQrInput] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [scanFailures, setScanFailures] = useState(0);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [printerConfigOpen, setPrinterConfigOpen] = useState(false);
  const onSecretLogoTap = useSecretTap(() => setPrinterConfigOpen(true));
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanBufferRef = useRef("");
  const scanLastAtRef = useRef(0);

  const submitQr = useCallback(
    async (raw: string) => {
      if (!raw.trim() || loading) return;
      setError("");
      setLoading(true);
      try {
        const result = await api.kioskQrLogin(raw);
        setScanFailures(0);
        onQrLogin(result.patient, result.appointment);
      } catch (err) {
        setScanFailures((n) => n + 1);
        setError(
          err instanceof Error
            ? err.message
            : "No se pudo leer ese código. Intente acercarlo nuevamente.",
        );
      } finally {
        setLoading(false);
      }
    },
    [loading, onQrLogin],
  );

  // Escucha nativa de lector 2D USB en Android (dispatchKeyEvent -> sigmed-usb-scan)
  useEffect(() => {
    if (step !== "welcome" && step !== "qr") return;
    const onUsbScan = (event: Event) => {
      if (loading) return;
      const code = (event as CustomEvent<{ code?: string }>).detail?.code?.trim();
      if (code && code.length >= 4) {
        void submitQr(code);
      }
    };
    window.addEventListener("sigmed-usb-scan", onUsbScan);
    return () => window.removeEventListener("sigmed-usb-scan", onUsbScan);
  }, [step, loading, submitQr]);

  // Escucha continua del lector físico QR/código de barras en navegador/web
  useEffect(() => {
    if (step !== "welcome" && step !== "qr") return;
    let idleTimer: number | null = null;
    const flushBuffer = () => {
      const payload = scanBufferRef.current.trim();
      scanBufferRef.current = "";
      if (payload.length >= 4) {
        void submitQr(payload);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (loading) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      const now = Date.now();
      if (now - scanLastAtRef.current > 350) {
        scanBufferRef.current = "";
      }
      scanLastAtRef.current = now;
      if (idleTimer) window.clearTimeout(idleTimer);

      if (event.key === "Enter" || event.key === "Tab") {
        if (scanBufferRef.current.trim().length >= 4) {
          event.preventDefault();
          flushBuffer();
        } else {
          scanBufferRef.current = "";
        }
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        scanBufferRef.current += event.key;
        if (scanBufferRef.current.length >= 6) {
          idleTimer = window.setTimeout(flushBuffer, 180);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [step, loading, submitQr]);

  useEffect(() => {
    if (step !== "qr") return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let raf = 0;

    const startScanner = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Cámara no disponible. Use el lector o pegue el código.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
            };
          }
        ).BarcodeDetector;
        if (!DetectorCtor) {
          setCameraError(
            "Escáner automático no soportado en este navegador. Use el lector USB o el campo de código.",
          );
          return;
        }
        const detector = new DetectorCtor({ formats: ["qr_code"] });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const found = await detector.detect(videoRef.current);
            if (found[0]?.rawValue) {
              void submitQr(found[0].rawValue);
              return;
            }
          } catch {
            // Ignore per-frame decode errors.
          }
          raf = window.requestAnimationFrame(() => void tick());
        };
        raf = window.requestAnimationFrame(() => void tick());
      } catch {
        setCameraError(
          "No se pudo abrir la cámara. Use el lector USB o escriba su cédula y PIN.",
        );
      }
    };

    void startScanner();
    return () => {
      cancelled = true;
      if (raf) window.cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [step, submitQr]);

  const handlePinSubmit = async (enteredPin: string) => {
    if (loading || enteredPin.length !== 4) return;
    setError("");
    setLoading(true);
    try {
      const list = await api.kioskLogin(`${letter}-${cedulaDigits}`, enteredPin);
      if (list.length === 1) {
        api.selectPatient(list[0].id);
        onLogin(list[0]);
        return;
      }
      if (list.length > 1) {
        setPatients(list);
        setStep("pick");
        return;
      }
      setError("No encontramos un perfil de paciente para esa cédula.");
    } catch (err) {
      setPin("");
      setError(
        err instanceof Error ? err.message : "Cédula o PIN incorrectos.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-backdrop">
      <div className="login-shell">
        {step === "welcome" && (
          <section key="kiosk-welcome" className="login-card login-card--animate">
            <header className="login-header">
              <img
                src="/logo.png"
                alt="SIGMED Táchira"
                className="login-logo"
                onClick={onSecretLogoTap}
              />
              <h1>¡Bienvenido!</h1>
            </header>

            <div className="scan-visual" aria-live="polite">
              <div className="scan-card-icon" aria-hidden="true">
                <svg
                  width="76"
                  height="76"
                  viewBox="0 0 64 64"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <rect x="8" y="8" width="18" height="18" rx="3" stroke="#03254c" strokeWidth="4" />
                  <rect x="14" y="14" width="6" height="6" rx="1" fill="#03254c" />
                  <rect x="38" y="8" width="18" height="18" rx="3" stroke="#03254c" strokeWidth="4" />
                  <rect x="44" y="14" width="6" height="6" rx="1" fill="#03254c" />
                  <rect x="8" y="38" width="18" height="18" rx="3" stroke="#03254c" strokeWidth="4" />
                  <rect x="14" y="44" width="6" height="6" rx="1" fill="#03254c" />
                  <rect x="38" y="38" width="7" height="7" rx="1" fill="#03254c" />
                  <rect x="49" y="38" width="7" height="7" rx="1" fill="#03254c" />
                  <rect x="38" y="49" width="7" height="7" rx="1" fill="#03254c" />
                  <rect x="49" y="49" width="7" height="7" rx="1" fill="#03254c" />
                </svg>
                <span className="scan-laser" />
              </div>

              <strong className="scan-title">
                {loading ? "Leyendo su cita..." : "Acerque su código QR al lector"}
              </strong>

              <div className="scan-arrow" aria-hidden="true">
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 5v14" />
                  <path d="m19 12-7 7-7-7" />
                </svg>
              </div>
            </div>

            {error && (
              <div className={scanFailures >= 2 ? "scanner-help" : ""} role="alert">
                <p className="error">{error}</p>
                {scanFailures >= 2 && (
                  <p className="scanner-help-text">
                    Toque el botón de abajo para entrar con su cédula.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              className={`welcome-btn ${
                scanFailures >= 2 ? "welcome-btn--primary" : "welcome-btn--secondary"
              }`}
              onClick={() => {
                setError("");
                setScanFailures(0);
                setCedulaDigits("");
                setPin("");
                setStep("nationality");
              }}
            >
              <div className="welcome-btn-text">
                <strong>Ingresar con cédula</strong>
                <span>Si no tiene su código QR</span>
              </div>
              <span className="welcome-btn-arrow" aria-hidden="true">
                →
              </span>
            </button>
          </section>
        )}

        {step === "qr" && (
          <form
            key="kiosk-qr"
            className="login-card login-card--animate"
            onSubmit={(e) => {
              e.preventDefault();
              void submitQr(qrInput);
            }}
          >
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setStep("welcome");
                }}
              >
                <IconChevronLeft />
                <span>Volver</span>
              </button>
              <span className="step-pill">Lector QR</span>
            </div>

            <header className="login-header">
              <h1>Acerque su código QR</h1>
              <p>Coloque el QR frente a la cámara o páselo por el lector.</p>
            </header>

            {!cameraError ? (
              <div className="qr-scanner">
                <video ref={videoRef} muted playsInline />
              </div>
            ) : (
              <p className="field-hint">{cameraError}</p>
            )}

            <label className="field">
              <span>Lector USB / Código manual</span>
              <input
                className="text-input"
                placeholder="Escanee aquí o pegue el código de la cita"
                value={qrInput}
                autoFocus
                disabled={loading}
                onChange={(e) => {
                  setQrInput(e.target.value);
                  if (error) setError("");
                }}
              />
            </label>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="btn btn--primary"
              disabled={loading || !qrInput.trim()}
            >
              {loading ? (
                <>
                  <Spinner />
                  <span>Buscando cita...</span>
                </>
              ) : (
                <span>Buscar cita</span>
              )}
            </button>
          </form>
        )}

        {step === "nationality" && (
          <section key="kiosk-nationality" className="login-card login-card--animate">
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                onClick={() => {
                  setError("");
                  setStep("welcome");
                }}
              >
                <IconChevronLeft />
                <span>Volver</span>
              </button>
            </div>

            <header className="login-header">
              <h1>¿Cuál es su documento?</h1>
              <p>Seleccione si su cédula es nacional o de extranjero.</p>
            </header>

            <div className="welcome-actions">
              <button
                type="button"
                className="welcome-btn welcome-btn--primary"
                onClick={() => {
                  setLetter("V");
                  setCedulaDigits("");
                  setError("");
                  setStep("cedula");
                }}
              >
                <div className="welcome-btn-text">
                  <strong>Nacional (V)</strong>
                  <span>Cédula venezolana</span>
                </div>
                <span className="welcome-btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>

              <button
                type="button"
                className="welcome-btn welcome-btn--secondary"
                onClick={() => {
                  setLetter("E");
                  setCedulaDigits("");
                  setError("");
                  setStep("cedula");
                }}
              >
                <div className="welcome-btn-text">
                  <strong>Extranjero (E)</strong>
                  <span>Cédula de extranjero</span>
                </div>
                <span className="welcome-btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
          </section>
        )}

        {step === "cedula" && (
          <section key="kiosk-cedula" className="login-card login-card--animate">
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                onClick={() => {
                  setError("");
                  setStep("nationality");
                }}
              >
                <IconChevronLeft />
                <span>Volver</span>
              </button>
              <span className="step-pill">
                {letter === "V" ? "Nacional" : "Extranjero"}
              </span>
            </div>

            <header className="login-header">
              <h1>Escriba su número de cédula</h1>
              <p>Toque los números en pantalla.</p>
            </header>

            <div className="kiosk-display" aria-live="polite">
              {cedulaDigits ? `${letter}-${cedulaDigits}` : `${letter}-________`}
            </div>

            <NumericKeypad
              onDigit={(d) => {
                if (cedulaDigits.length < 9) {
                  setCedulaDigits((prev) => prev + d);
                  if (error) setError("");
                }
              }}
              onBackspace={() => setCedulaDigits((prev) => prev.slice(0, -1))}
              onClear={() => setCedulaDigits("")}
            />

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button
              type="button"
              className="btn btn--primary"
              disabled={cedulaDigits.length < 6}
              onClick={() => {
                setError("");
                setPin("");
                setStep("pin");
              }}
            >
              Continuar al PIN →
            </button>
          </section>
        )}

        {step === "pin" && (
          <section key="kiosk-pin" className="login-card login-card--animate">
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setPin("");
                  setStep("cedula");
                }}
              >
                <IconChevronLeft />
                <span>Cambiar cédula</span>
              </button>
              <span className="step-pill">
                {letter === "V" ? "Nacional" : "Extranjero"}
              </span>
            </div>

            <header className="login-header">
              <h1>Ingrese su PIN de 4 dígitos</h1>
              <p>{letter}-{cedulaDigits}</p>
            </header>

            <div className="pin-dots" aria-label={`PIN ${pin.length} de 4 dígitos`}>
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`pin-dot ${i < pin.length ? "pin-dot--on" : ""}`}
                />
              ))}
            </div>

            <NumericKeypad
              disabled={loading}
              onDigit={(d) => {
                if (pin.length >= 4 || loading) return;
                const next = pin + d;
                setPin(next);
                if (error) setError("");
                if (next.length === 4) {
                  void handlePinSubmit(next);
                }
              }}
              onBackspace={() => setPin((prev) => prev.slice(0, -1))}
              onClear={() => setPin("")}
            />

            {loading && (
              <div className="loading-box" role="status" aria-live="polite">
                <Spinner />
                <span>Verificando...</span>
              </div>
            )}

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
        )}

        {step === "pick" && (
          <section key="kiosk-pick" className="login-card login-card--animate">
            <header className="login-header">
              <h1>Seleccione el paciente</h1>
              <p>Toque su nombre para continuar.</p>
            </header>
            <div className="demo">
              {patients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="demo-patient"
                  onClick={() => {
                    api.selectPatient(p.id);
                    onLogin(p);
                  }}
                >
                  <span>{p.name}</span>
                  <small>{p.phone}</small>
                </button>
              ))}
            </div>
          </section>
        )}

        <p className="login-footer">MPPS · IVSS · Dirección de Salud Regional</p>
      </div>
      <BtPrinterConfigModal
        open={printerConfigOpen}
        onClose={() => setPrinterConfigOpen(false)}
      />
    </main>
  );
}

type LiveLoginStep =
  | "welcome"
  | "password"
  | "pin"
  | "register_account"
  | "pick"
  | "register";

function PasswordInput({
  value,
  onChange,
  placeholder = "••••••••",
  disabled,
  autoComplete = "current-password",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="input-wrap">
      <input
        className="text-input text-input--password"
        type={visible ? "text" : "password"}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="input-eye"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        disabled={disabled}
      >
        {visible ? (
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}

function OtpBoxes({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const updateAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, "");
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? "" : d)).join("");
      onChange(next);
      return;
    }
    if (clean.length > 1) {
      const sliced = clean.slice(0, 6);
      onChange(sliced);
      const focusIdx = Math.min(sliced.length, 5);
      refs.current[focusIdx]?.focus();
      return;
    }
    const nextArr = [...digits];
    nextArr[index] = clean;
    onChange(nextArr.join(""));
    if (index < 5) {
      refs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="otp-grid" role="group" aria-label="Código de 6 dígitos">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          className={`otp-box ${digit ? "otp-box--filled" : ""}`}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={6}
          value={digit}
          disabled={disabled}
          aria-label={`Dígito ${index + 1}`}
          onChange={(e) => updateAt(index, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digit && index > 0) {
              refs.current[index - 1]?.focus();
            }
          }}
        />
      ))}
    </div>
  );
}

const LAST_EMAIL_KEY = "spns_last_email";

function LiveLogin({ onLogin }: { onLogin: (patient: Patient) => void }) {
  const [step, setStep] = useState<LiveLoginStep>("welcome");
  const [email, setEmail] = useState(
    () => localStorage.getItem(LAST_EMAIL_KEY) ?? "",
  );
  const [cedulaType, setCedulaType] = useState<"V" | "E">("V");
  const [cedulaDigits, setCedulaDigits] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [enableBiometric, setEnableBiometric] = useState(true);
  const [biometricState, setBiometricState] = useState<{
    available: boolean;
    hasSavedCredentials: boolean;
  }>({ available: false, hasSavedCredentials: false });
  const [patients, setPatients] = useState<Patient[]>([]);
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<"female" | "male">("female");
  const [birthDate, setBirthDate] = useState("1990-01-01");
  const [address, setAddress] = useState("Táchira, Venezuela");
  const [registerWizardStep, setRegisterWizardStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void isBiometricReady().then(setBiometricState);
  }, []);

  const finishAuthWithPatients = (list: Patient[]) => {
    if (email.trim()) {
      localStorage.setItem(LAST_EMAIL_KEY, email.trim().toLowerCase());
    }
    if (list.length === 1) {
      api.selectPatient(list[0].id);
      onLogin(list[0]);
      return;
    }
    if (list.length > 1) {
      setPatients(list);
      setStep("pick");
      return;
    }
    setStep("register");
  };

  const handlePasswordLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    const identifier = email.trim();
    if (!identifier || !password) {
      setError("Ingrese su correo o cédula y su contraseña.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const list = await api.loginWithPassword(identifier, password);
      if (biometricState.available && enableBiometric) {
        const saved = await saveBiometricCredentials(identifier, password);
        if (saved) {
          setBiometricState((prev) => ({ ...prev, hasSavedCredentials: true }));
        }
      }
      finishAuthWithPatients(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Credenciales incorrectas.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePinLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (!/^\d{6,9}$/.test(cedulaDigits)) {
      setError("Ingrese un número de cédula válido (6 a 9 dígitos).");
      return;
    }
    if (!/^\d{4}$/.test(pin.trim())) {
      setError("Ingrese su PIN de 4 dígitos.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const list = await api.kioskLogin(`${cedulaType}-${cedulaDigits}`, pin.trim());
      finishAuthWithPatients(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Cédula o PIN incorrectos.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricLogin = async () => {
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const creds = await loginWithBiometricPrompt();
      if (!creds) {
        setError("No se pudo verificar su huella o biometría.");
        return;
      }
      const list = await api.loginWithPassword(creds.username, creds.password);
      finishAuthWithPatients(list);
    } catch (err) {
      await clearBiometricCredentials();
      setBiometricState((prev) => ({ ...prev, hasSavedCredentials: false }));
      setError(
        err instanceof Error
          ? `${err.message} Inicie sesión con su contraseña.`
          : "Sesión biométrica vencida. Ingrese con su contraseña.",
      );
      setStep("password");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;

    if (registerWizardStep === 1) {
      if (fullName.trim().length < 3) {
        setError("Ingrese su nombre completo.");
        return;
      }
      if (!/^\d{6,9}$/.test(cedulaDigits)) {
        setError("Ingrese un número de cédula válido (6 a 9 dígitos).");
        return;
      }
      if (!/^\+?\d{10,15}$/.test(phone.replace(/[\s-]/g, ""))) {
        setError("Ingrese un número de teléfono válido (ej. 04141234567).");
        return;
      }
      setError("");
      setRegisterWizardStep(2);
      return;
    }

    if (registerWizardStep === 2) {
      if (!email.includes("@")) {
        setError("Ingrese un correo electrónico válido.");
        return;
      }
      if (password.length < 8) {
        setError("La contraseña debe tener al menos 8 caracteres.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Las contraseñas no coinciden.");
        return;
      }
      setError("");
      setRegisterWizardStep(3);
      return;
    }

    if (!/^\d{4}$/.test(pin.trim())) {
      setError("Configure un PIN numérico de 4 dígitos para el Tótem.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const emailClean = email.trim().toLowerCase();
      const created = await api.registerAccount({
        name: fullName,
        gender,
        dateOfBirth: birthDate,
        address,
        email: emailClean,
        phoneNumber: phone.replace(/[\s-]/g, ""),
        cedula: `${cedulaType}-${cedulaDigits}`,
        password,
        pin: pin.trim(),
      });
      localStorage.setItem(LAST_EMAIL_KEY, emailClean);
      if (biometricState.available && enableBiometric) {
        await saveBiometricCredentials(emailClean, password);
      }
      onLogin(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo crear la cuenta.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (fullName.trim().length < 3) {
      setError("Ingrese el nombre completo del paciente.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const created = await api.registerPatient({
        name: fullName,
        gender,
        dateOfBirth: birthDate,
        address,
      });
      onLogin(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo registrar el paciente.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-backdrop">
      <ParticleField className="particle-field" />
      <div className="login-shell">
        {step === "welcome" && (
          <section key="welcome" className="login-card login-card--animate">
            <header className="login-header">
              <img src="/logo.png" alt="Logo SIGMED Táchira" className="login-logo" />
              <span className="login-chip">Sistema Público Nacional de Salud</span>
              <h1>Sus citas médicas</h1>
              <p>Toque una opción para comenzar:</p>
            </header>

            <div className="welcome-actions">
              {biometricState.available && biometricState.hasSavedCredentials && (
                <button
                  type="button"
                  className="welcome-btn welcome-btn--primary"
                  disabled={loading}
                  onClick={() => void handleBiometricLogin()}
                >
                  <div className="welcome-btn-text">
                    <strong>Ingresar con huella / biometría</strong>
                    <span>Acceso rápido y seguro</span>
                  </div>
                  <span className="welcome-btn-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              )}

              <button
                type="button"
                className={`welcome-btn ${
                  biometricState.available && biometricState.hasSavedCredentials
                    ? "welcome-btn--secondary"
                    : "welcome-btn--primary"
                }`}
                onClick={() => {
                  setError("");
                  setStep("password");
                }}
              >
                <div className="welcome-btn-text">
                  <strong>Ingresar</strong>
                  <span>Con correo/cédula, contraseña o PIN</span>
                </div>
                <span className="welcome-btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>

              <button
                type="button"
                className="welcome-btn welcome-btn--secondary"
                onClick={() => {
                  setError("");
                  setPassword("");
                  setConfirmPassword("");
                  setPin("");
                  setRegisterWizardStep(1);
                  setStep("register_account");
                }}
              >
                <div className="welcome-btn-text">
                  <strong>Crear cuenta</strong>
                  <span>Contraseña y PIN para el tótem</span>
                </div>
                <span className="welcome-btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
            {error && (
              <p className="error" role="alert" style={{ marginTop: "0.75rem" }}>
                {error}
              </p>
            )}
          </section>
        )}

        {step === "password" && (
          <form
            key="password"
            className="login-card login-card--animate"
            onSubmit={handlePasswordLogin}
            noValidate
          >
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setStep("welcome");
                }}
              >
                <IconChevronLeft />
                <span>Volver</span>
              </button>
            </div>

            <header className="login-header">
              <img src="/logo.png" alt="Logo SIGMED Táchira" className="login-logo" />
              <h1>Ingresar</h1>
              <p>Escriba su correo o cédula y su contraseña.</p>
            </header>

            <label className="field">
              <span>Correo electrónico o cédula</span>
              <input
                className="text-input"
                type="text"
                autoComplete="username"
                placeholder="correo@ejemplo.com o V-12345678"
                value={email}
                disabled={loading}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
              />
            </label>

            <label className="field">
              <span>Contraseña</span>
              <PasswordInput
                value={password}
                disabled={loading}
                onChange={(val) => {
                  setPassword(val);
                  if (error) setError("");
                }}
              />
            </label>

            {biometricState.available && (
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.9rem",
                  color: "#334155",
                  marginBottom: "0.5rem",
                }}
              >
                <input
                  type="checkbox"
                  checked={enableBiometric}
                  onChange={(e) => setEnableBiometric(e.target.checked)}
                />
                <span>Activar ingreso con huella / biometría en este teléfono</span>
              </label>
            )}

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Spinner />
                  <span>Ingresando...</span>
                </>
              ) : (
                <span>Ingresar</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn--soft"
              disabled={loading}
              onClick={() => {
                setError("");
                setPassword("");
                setPin("");
                setStep("pin");
              }}
            >
              Entrar con mi PIN de 4 dígitos
            </button>
          </form>
        )}

        {step === "pin" && (
          <form
            key="pin"
            className="login-card login-card--animate"
            onSubmit={handlePinLogin}
            noValidate
          >
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setStep("password");
                }}
              >
                <IconChevronLeft />
                <span>Volver</span>
              </button>
            </div>

            <header className="login-header">
              <img src="/logo.png" alt="Logo SIGMED Táchira" className="login-logo" />
              <h1>Ingresar con PIN</h1>
              <p>Use su cédula y su PIN de 4 dígitos.</p>
            </header>

            <label className="field">
              <span>Cédula</span>
              <div className="kiosk-cedula-row">
                <select
                  aria-label="Tipo de cédula"
                  className="text-input kiosk-letter"
                  value={cedulaType}
                  disabled={loading}
                  onChange={(e) =>
                    setCedulaType(e.target.value as "V" | "E")
                  }
                >
                  <option value="V">V-</option>
                  <option value="E">E-</option>
                </select>
                <input
                  className="text-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  placeholder="12345678"
                  value={cedulaDigits}
                  disabled={loading}
                  onChange={(e) => {
                    setCedulaDigits(
                      e.target.value.replace(/\D/g, "").slice(0, 9),
                    );
                    if (error) setError("");
                  }}
                />
              </div>
            </label>

            <label className="field">
              <span>PIN de 4 dígitos</span>
              <input
                className="text-input"
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                value={pin}
                disabled={loading}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                  if (error) setError("");
                }}
              />
            </label>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Spinner />
                  <span>Verificando...</span>
                </>
              ) : (
                <span>Ingresar con PIN</span>
              )}
            </button>
          </form>
        )}

        {step === "register_account" && (
          <form
            key={`register_account_${registerWizardStep}`}
            className="login-card login-card--animate"
            onSubmit={handleRegisterAccount}
            noValidate
          >
            <div className="login-top">
              <button
                type="button"
                className="back-pill"
                disabled={loading}
                onClick={() => {
                  setError("");
                  if (registerWizardStep > 1) {
                    setRegisterWizardStep((s) => (s === 3 ? 2 : 1));
                  } else {
                    setStep("welcome");
                  }
                }}
              >
                <IconChevronLeft />
                <span>Volver</span>
              </button>
              <span className="step-pill">Paso {registerWizardStep} de 3</span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "0.4rem",
                marginBottom: "0.85rem",
              }}
              aria-hidden="true"
            >
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  style={{
                    height: "5px",
                    borderRadius: "999px",
                    background: n <= registerWizardStep ? "#00a3ff" : "#e2e8f0",
                    transition: "background 0.2s ease",
                  }}
                />
              ))}
            </div>

            <header className="login-header">
              <h1>
                {registerWizardStep === 1
                  ? "Datos personales"
                  : registerWizardStep === 2
                    ? "Correo y contraseña"
                    : "PIN para el Tótem"}
              </h1>
              <p>
                {registerWizardStep === 1
                  ? "Complete su identificación básica para crear su perfil."
                  : registerWizardStep === 2
                    ? "Estos datos le permitirán ingresar desde el teléfono o la web."
                    : "El PIN de 4 dígitos le servirá para anunciar su llegada en el tótem."}
              </p>
            </header>

            {registerWizardStep === 1 && (
              <>
                <label className="field">
                  <span>Nombre completo</span>
                  <input
                    className="text-input"
                    placeholder="Ej. María Pérez"
                    value={fullName}
                    disabled={loading}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (error) setError("");
                    }}
                  />
                </label>

                <div className="field-row">
                  <label className="field">
                    <span>Cédula</span>
                    <div className="kiosk-cedula-row">
                      <select
                        aria-label="Tipo de cédula"
                        className="text-input kiosk-letter"
                        value={cedulaType}
                        disabled={loading}
                        onChange={(e) =>
                          setCedulaType(e.target.value as "V" | "E")
                        }
                      >
                        <option value="V">V-</option>
                        <option value="E">E-</option>
                      </select>
                      <input
                        className="text-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={9}
                        placeholder="12345678"
                        value={cedulaDigits}
                        disabled={loading}
                        onChange={(e) => {
                          setCedulaDigits(
                            e.target.value.replace(/\D/g, "").slice(0, 9),
                          );
                          if (error) setError("");
                        }}
                      />
                    </div>
                  </label>

                  <label className="field">
                    <span>Teléfono</span>
                    <input
                      className="text-input"
                      type="tel"
                      inputMode="tel"
                      placeholder="04141234567"
                      value={phone}
                      disabled={loading}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (error) setError("");
                      }}
                    />
                  </label>
                </div>

                <div className="field-row">
                  <label className="field">
                    <span>Sexo</span>
                    <select
                      className="text-input"
                      value={gender}
                      disabled={loading}
                      onChange={(e) =>
                        setGender(e.target.value as "female" | "male")
                      }
                    >
                      <option value="female">Femenino</option>
                      <option value="male">Masculino</option>
                    </select>
                  </label>

                  <label className="field">
                    <span>Nacimiento</span>
                    <input
                      className="text-input"
                      type="date"
                      value={birthDate}
                      disabled={loading}
                      onChange={(e) => setBirthDate(e.target.value)}
                    />
                  </label>
                </div>
              </>
            )}

            {registerWizardStep === 2 && (
              <>
                <label className="field">
                  <span>Correo electrónico</span>
                  <input
                    className="text-input"
                    type="email"
                    inputMode="email"
                    placeholder="correo@ejemplo.com"
                    value={email}
                    disabled={loading}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError("");
                    }}
                  />
                </label>

                <label className="field">
                  <span>Contraseña (mín. 8 caracteres)</span>
                  <PasswordInput
                    value={password}
                    disabled={loading}
                    autoComplete="new-password"
                    onChange={(val) => {
                      setPassword(val);
                      if (error) setError("");
                    }}
                  />
                </label>

                <label className="field">
                  <span>Confirmar contraseña</span>
                  <PasswordInput
                    value={confirmPassword}
                    disabled={loading}
                    autoComplete="new-password"
                    onChange={(val) => {
                      setConfirmPassword(val);
                      if (error) setError("");
                    }}
                  />
                </label>

                <div className="pw-rules" aria-live="polite">
                  <span
                    className={`pw-rule ${password.length >= 8 ? "pw-rule--ok" : ""}`}
                  >
                    {password.length >= 8 ? "✓" : "○"} Mínimo 8 caracteres
                  </span>
                  <span
                    className={`pw-rule ${
                      password.length > 0 && password === confirmPassword
                        ? "pw-rule--ok"
                        : ""
                    }`}
                  >
                    {password.length > 0 && password === confirmPassword
                      ? "✓"
                      : "○"}{" "}
                    Las contraseñas coinciden
                  </span>
                </div>
              </>
            )}

            {registerWizardStep === 3 && (
              <>
                <label className="field">
                  <span>PIN de 4 dígitos para el Tótem</span>
                  <input
                    className="text-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    value={pin}
                    disabled={loading}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                      if (error) setError("");
                    }}
                  />
                </label>

                {biometricState.available && (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      fontSize: "0.9rem",
                      color: "#334155",
                      marginBottom: "0.5rem",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={enableBiometric}
                      onChange={(e) => setEnableBiometric(e.target.checked)}
                    />
                    <span>Activar ingreso con huella / biometría</span>
                  </label>
                )}
              </>
            )}

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Spinner />
                  <span>Creando cuenta...</span>
                </>
              ) : registerWizardStep < 3 ? (
                <span>Siguiente →</span>
              ) : (
                <span>Crear cuenta y entrar</span>
              )}
            </button>
          </form>
        )}

        {step === "pick" && (
          <div className="login-card">
            <header className="login-header">
              <img src="/logo.png" alt="Logo SIGMED Táchira" className="login-logo" />
              <h1>Seleccione el paciente</h1>
              <p>Hay varios perfiles asociados a este número telefónico.</p>
            </header>

            <div className="demo">
              {patients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="demo-patient"
                  onClick={() => {
                    api.selectPatient(p.id);
                    onLogin(p);
                  }}
                >
                  <span>{p.name}</span>
                  <small>{p.phone}</small>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn--soft"
              onClick={() => setStep("register")}
            >
              + Registrar otro paciente
            </button>
          </div>
        )}

        {step === "register" && (
          <form
            key="register"
            className="login-card login-card--animate"
            onSubmit={handleRegister}
            noValidate
          >
            <div className="login-top">
              <span className="step-pill">Paso 4 de 4</span>
            </div>

            <header className="login-header">
              <h1>Datos del paciente</h1>
              <p>Último paso para poder agendar su primera cita.</p>
            </header>

            <label className="field">
              <span>Nombre completo</span>
              <input
                className="text-input"
                placeholder="Ej. María Pérez"
                value={fullName}
                disabled={loading}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>

            <div className="field-row">
              <label className="field">
                <span>Sexo</span>
                <select
                  className="text-input"
                  value={gender}
                  disabled={loading}
                  onChange={(e) => setGender(e.target.value as "female" | "male")}
                >
                  <option value="female">Femenino</option>
                  <option value="male">Masculino</option>
                </select>
              </label>

              <label className="field">
                <span>Fecha de nacimiento</span>
                <input
                  className="text-input"
                  type="date"
                  value={birthDate}
                  disabled={loading}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Dirección</span>
              <input
                className="text-input"
                placeholder="Sector, municipio, estado"
                value={address}
                disabled={loading}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Spinner />
                  <span>Registrando...</span>
                </>
              ) : (
                <span>Guardar y continuar</span>
              )}
            </button>
          </form>
        )}

        <p className="login-footer">MPPS · IVSS · Dirección de Salud Regional</p>
      </div>
    </main>
  );
}

function AppointmentCard({
  appointment,
  practitioner,
  facility,
  onClick,
}: {
  appointment: Appointment;
  practitioner?: Practitioner;
  facility?: Facility;
  onClick: () => void;
}) {
  const cancelled = appointment.status === "cancelled";
  const specialty =
    appointment.practitionerSpecialty ?? practitioner?.specialty ?? "Consulta";
  const doctorName =
    appointment.practitionerName ?? practitioner?.name ?? "Profesional asignado";
  const facilityName =
    appointment.facilityName ?? facility?.name ?? "Centro de salud";

  return (
    <button
      className={`card appt ${cancelled ? "appt--cancelled" : ""}`}
      onClick={onClick}
    >
      <div className="appt-date">
        <strong>{new Date(appointment.startsAt).getDate()}</strong>
        <span>
          {new Date(appointment.startsAt)
            .toLocaleDateString("es-VE", { month: "short" })
            .replace(".", "")}
        </span>
      </div>
      <div className="appt-body">
        <span className="appt-specialty">{specialty}</span>
        <strong>{doctorName}</strong>
        <small>
          {time(appointment.startsAt)} · {facilityName}
        </small>
      </div>
      <div className="appt-side">
        {appointment.status === "booked" && isToday(appointment.startsAt) ? (
          <span className="badge badge--accent">
            {appointment.tokenCode ??
              (appointment.tokenNumber
                ? `Turno ${appointment.tokenNumber}`
                : "Hoy")}
          </span>
        ) : cancelled ? (
          <span className="badge badge--muted">Cancelada</span>
        ) : appointment.attendanceConfirmed ? (
          <span className="badge">Asistencia confirmada</span>
        ) : (
          <span className="badge badge--warn">Programada</span>
        )}
        <span className="chevron" aria-hidden="true">
          <IconChevronRight />
        </span>
      </div>
    </button>
  );
}

function Toast({
  notice,
  onClose,
}: {
  notice: QueueNotice | null;
  onClose: () => void;
}) {
  if (!notice) return null;

  return (
    <div
      className={`toast ${notice.urgent ? "toast--urgent" : ""}`}
      role="status"
      aria-live="polite"
    >
      <div className="toast-icon" aria-hidden="true">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </div>
      <div className="toast-body">
        <strong>{notice.title}</strong>
        <span>{notice.body}</span>
      </div>
      <button
        type="button"
        className="toast-close"
        onClick={onClose}
        aria-label="Cerrar notificación"
      >
        <IconClose />
      </button>
    </div>
  );
}

function KioskPinCard({ onNotify }: { onNotify: (notice: QueueNotice) => void }) {
  const [open, setOpen] = useState(false);
  const [letter, setLetter] = useState("V");
  const [digits, setDigits] = useState("");
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const savePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (digits.length < 6 || digits.length > 9) {
      setError("Ingrese una cédula válida (6 a 9 dígitos).");
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError("El PIN debe tener exactamente 4 dígitos.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await api.setPin(`${letter}-${digits}`, pin);
      setOpen(false);
      setPin("");
      onNotify({
        title: "PIN de tótem guardado",
        body: "Ya puede ingresar en cualquier tótem con su cédula y PIN.",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el PIN.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className="btn btn--soft"
        onClick={() => setOpen(true)}
      >
        Configurar PIN para Tótem
      </button>
    );
  }

  return (
    <form className="card pin-setup-card" onSubmit={savePin} noValidate>
      <div className="pin-setup-head">
        <strong>PIN para Tótem presencial</strong>
        <button
          type="button"
          className="toast-close"
          onClick={() => setOpen(false)}
          aria-label="Cerrar"
        >
          <IconClose />
        </button>
      </div>
      <p className="field-hint">
        Permite consultar citas en un tótem usando solo su cédula y 4 dígitos.
      </p>
      <div className="cedula">
        <select
          value={letter}
          onChange={(e) => setLetter(e.target.value)}
          disabled={saving}
          aria-label="Nacionalidad"
        >
          <option value="V">V</option>
          <option value="E">E</option>
        </select>
        <input
          inputMode="numeric"
          placeholder="Cédula (ej. 22345678)"
          value={digits}
          disabled={saving}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, ""))}
        />
      </div>
      <input
        className="text-input text-input--code"
        inputMode="numeric"
        maxLength={4}
        placeholder="PIN 4 dígitos"
        value={pin}
        disabled={saving}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--primary" disabled={saving}>
        {saving ? "Guardando..." : "Guardar PIN"}
      </button>
    </form>
  );
}

function BiometricSecurityCard({
  onNotify,
}: {
  onNotify: (notice: QueueNotice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<{
    available: boolean;
    hasSavedCredentials: boolean;
  }>({ available: false, hasSavedCredentials: false });
  const [identifier, setIdentifier] = useState(
    () => localStorage.getItem(LAST_EMAIL_KEY) ?? "",
  );
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void isBiometricReady().then(setStatus);
  }, []);

  if (!status.available) {
    return null;
  }

  const handleSaveBiometric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!identifier.trim() || !password) {
      setError("Ingrese su correo o cédula y su contraseña actual.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await api.loginWithPassword(identifier.trim(), password);
      const saved = await saveBiometricCredentials(identifier.trim(), password);
      if (!saved) {
        setError("No se pudo activar la huella en este dispositivo.");
        return;
      }
      const checked = await loginWithBiometricPrompt();
      if (!checked) {
        await clearBiometricCredentials();
        setError("No se confirmó la huella biométrica.");
        return;
      }
      setStatus({ available: true, hasSavedCredentials: true });
      setPassword("");
      setOpen(false);
      onNotify({
        title: "Huella configurada",
        body: "Ya puede ingresar con su huella o biometría en este teléfono.",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron verificar sus credenciales.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDisableBiometric = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await clearBiometricCredentials();
      setStatus((prev) => ({ ...prev, hasSavedCredentials: false }));
      setOpen(false);
      onNotify({
        title: "Huella desactivada",
        body: "El ingreso biométrico se quitó de este dispositivo.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className={`icon-btn ${status.hasSavedCredentials ? "icon-btn--accent" : ""}`}
        onClick={() => setOpen(true)}
        aria-label={
          status.hasSavedCredentials
            ? "Cambiar o desactivar huella"
            : "Configurar ingreso con huella"
        }
        title={
          status.hasSavedCredentials
            ? "Huella activa (toca para cambiar)"
            : "Configurar huella"
        }
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
          <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
          <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
          <path d="M2 12a10 10 0 0 1 18-6" />
          <path d="M2 16h.01" />
          <path d="M21.8 16c.2-2 .131-5.354 0-6" />
          <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
          <path d="M8.65 22c.21-.66.45-1.32.57-2" />
          <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
        </svg>
      </button>
    );
  }

  return (
    <div
      className="slot-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) {
          setOpen(false);
          setError("");
          setPassword("");
        }
      }}
    >
      <form
        className="slot-modal-card"
        onSubmit={handleSaveBiometric}
        noValidate
      >
        <h3 id="biometric-modal-title">
          {status.hasSavedCredentials
            ? "Huella biométrica"
            : "Activar ingreso con huella"}
        </h3>
        <p className="field-hint" style={{ margin: 0 }}>
          Confirme su contraseña para vincular o actualizar la huella en este teléfono.
        </p>
        <input
          className="text-input"
          type="text"
          placeholder="Correo o cédula (V-12345678)"
          value={identifier}
          disabled={saving}
          onChange={(e) => {
            setIdentifier(e.target.value);
            if (error) setError("");
          }}
        />
        <PasswordInput
          value={password}
          disabled={saving}
          placeholder="Contraseña actual"
          onChange={(val) => {
            setPassword(val);
            if (error) setError("");
          }}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="slot-modal-actions">
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving
              ? "Verificando..."
              : status.hasSavedCredentials
                ? "Actualizar huella"
                : "Activar huella"}
          </button>
          {status.hasSavedCredentials && (
            <button
              type="button"
              className="btn btn--soft"
              disabled={saving}
              onClick={() => void handleDisableBiometric()}
            >
              Desactivar huella
            </button>
          )}
          <button
            type="button"
            className="btn btn--ghost"
            disabled={saving}
            onClick={() => {
              setOpen(false);
              setError("");
              setPassword("");
            }}
          >
            Cerrar
          </button>
        </div>
      </form>
    </div>
  );
}

function Home({
  patient,
  onBook,
  onOpen,
  onHistory,
  onNotify,
  onLogout,
}: {
  patient: Patient;
  onBook: () => void;
  onOpen: (appointment: Appointment) => void;
  onHistory: () => void;
  onNotify: (notice: QueueNotice) => void;
  onLogout: () => void;
}) {
  const [appointments, setAppointments] = useState<Appointment[]>(() => {
    try {
      const raw = localStorage.getItem(`sigmed_mobile_appts_v1:${patient.id}`);
      return raw ? (JSON.parse(raw) as Appointment[]) : [];
    } catch {
      return [];
    }
  });
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [practitioners, setPractitioners] = useState<Practitioner[]>([]);
  const [loading, setLoading] = useState(() => {
    try {
      return !localStorage.getItem(`sigmed_mobile_appts_v1:${patient.id}`);
    } catch {
      return true;
    }
  });
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [showTurnModal, setShowTurnModal] = useState(false);
  const token = useQueuePosition(patient.id, onNotify);
  const [demoStep, setDemoStep] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    api
      .appointments(patient.id)
      .then((appts) => {
        if (!active) return;
        setAppointments(appts);
        try {
          localStorage.setItem(
            `sigmed_mobile_appts_v1:${patient.id}`,
            JSON.stringify(appts),
          );
        } catch {
          // Ignorar cuota de almacenamiento
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar sus citas.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api
      .facilitiesPage({ page: 1, limit: 24 })
      .then((res) => {
        if (active) setFacilities(res.results);
      })
      .catch(() => {
        // Las citas ya cargaron; ignorar fallo secundario de centros
      });

    if (isDemo) {
      api
        .practitioners()
        .then((docs) => {
          if (active) setPractitioners(docs);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [patient.id, refreshTick]);

  const upcoming = appointments.filter(
    (a) =>
      a.status === "booked" &&
      (isToday(a.startsAt) || new Date(a.startsAt) >= new Date()),
  );

  const pastOrCancelled = appointments.filter(
    (a) => a.status === "cancelled" || a.status === "fulfilled",
  );

  const pendingConfirmation = upcoming.find(
    (a) => !a.attendanceConfirmed && daysUntil(a.startsAt) <= 3,
  );

  const confirmAttendanceFromHome = async (appointment: Appointment) => {
    if (confirmingId) return;
    setConfirmingId(appointment.id);
    try {
      await api.confirmAttendance(appointment.id);
      setRefreshTick((t) => t + 1);
      onNotify({
        title: "Asistencia confirmada",
        body: "Gracias. Su cupo quedó asegurado.",
      });
    } finally {
      setConfirmingId(null);
    }
  };

  const triggerDemoNotification = () => {
    const samples: QueueNotice[] = [
      {
        title: "Aviso 3 días antes",
        body: "Faltan 3 días para su cita. Recuerde confirmar su asistencia.",
      },
      {
        title: "Aviso 1 día antes",
        body: "Mañana es su cita. Confirme su asistencia para asegurar el cupo.",
      },
      {
        title: "Su turno se acerca",
        body: `Faltan 2 personas · Turno ${token?.number ?? 14}`,
      },
      {
        title: "¡Es su turno!",
        body: `Turno ${token?.number ?? 14} · Pase al Consultorio 3`,
        urgent: true,
      },
    ];
    const next = samples[demoStep % samples.length];
    if (next.urgent) navigator.vibrate?.(200);
    onNotify(next);
    setDemoStep((prev) => prev + 1);
  };

  const reminderLabel = (iso: string) => {
    const diff = daysUntil(iso);
    if (diff <= 0) return "Su cita es hoy";
    if (diff === 1) return "Aviso 1 día antes · Su cita es mañana";
    if (diff === 3) return "Aviso 3 días antes · Confirme su asistencia";
    return `Faltan ${diff} días para su cita`;
  };

  return (
    <main className="screen">
      <header className="topbar">
        <Logo />
        <div className="topbar-actions">
          {!IS_KIOSK && !isDemo && <BiometricSecurityCard onNotify={onNotify} />}
          <span className="patient-chip">{patient.name.split(" ")[0]}</span>
          <button
            type="button"
            className="logout-btn"
            onClick={onLogout}
            aria-label="Cerrar sesión"
          >
            Salir
          </button>
        </div>
      </header>

      <div className="home-grid">
        <aside className="home-aside">
          <section className="home-hero">
            <div className="home-hero-copy">
              <span className="home-hero-eyebrow">
                Sistema Público Nacional de Salud
              </span>
              <h1>Hola, {patient.name.split(" ")[0]}</h1>
              <p>
                Aquí puede ver sus citas, confirmar asistencia o agendar una nueva.
              </p>
            </div>
            <button type="button" className="home-hero-cta" onClick={onBook}>
              <span aria-hidden="true">+</span> Agendar cita
            </button>
          </section>

          {token && (
            <button
              type="button"
              className="token-card token-card--btn"
              onClick={() => setShowTurnModal(true)}
            >
              <div>
                <p>Su turno · {token.specialty || "Consulta médica"}</p>
                <strong>{token.code}</strong>
              </div>
              <div className="token-meta">
                <span>Ver turno</span>
                <small>
                  {token.ahead === 0
                    ? "Es el próximo"
                    : `${token.ahead} personas antes`}
                </small>
              </div>
            </button>
          )}

          {pendingConfirmation && (
            <section className="card reminder-card">
              <div className="reminder-copy">
                <span className="reminder-tag">
                  {reminderLabel(pendingConfirmation.startsAt)}
                </span>
                <strong>
                  ¿Asistirá a su cita de las {time(pendingConfirmation.startsAt)}?
                </strong>
                <p>
                  Confirme su asistencia para agilizar su recepción en el centro.
                </p>
              </div>
              <button
                type="button"
                className="btn btn--primary"
                disabled={confirmingId === pendingConfirmation.id}
                onClick={() => void confirmAttendanceFromHome(pendingConfirmation)}
              >
                {confirmingId === pendingConfirmation.id ? (
                  <>
                    <Spinner />
                    <span>Confirmando...</span>
                  </>
                ) : (
                  <span>Confirmar asistencia</span>
                )}
              </button>
            </section>
          )}

          {!IS_KIOSK && !isDemo && <KioskPinCard onNotify={onNotify} />}

          {isDemo && (
            <button
              type="button"
              className="btn btn--demo-notify"
              onClick={triggerDemoNotification}
            >
              <span>Probar notificación (avisos y turno)</span>
            </button>
          )}
        </aside>

        <section className="home-main">
          {error && (
            <div className="card error-card" role="alert">
              <p className="error">{error}</p>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setRefreshTick((t) => t + 1)}
              >
                Reintentar
              </button>
            </div>
          )}

          <div className="section-head">
            <h2 className="section-title">Próximas citas</h2>
            <button type="button" className="link-btn" onClick={onHistory}>
              Historial
            </button>
          </div>

          {loading ? (
            <div
              className="skeleton-list"
              role="status"
              aria-live="polite"
              aria-label="Cargando sus citas"
            >
              <div className="skeleton-card" />
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </div>
          ) : upcoming.length === 0 ? (
            <div className="empty empty--guided">
              <span className="empty-icon" aria-hidden="true">
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="5" width="18" height="16" rx="3" />
                  <path d="M8 3v4M16 3v4M3 11h18" />
                </svg>
              </span>
              <strong>Aún no tiene citas programadas</strong>
              <p>Agende su consulta en 3 pasos simples: elija centro, médico y horario.</p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={onBook}
              >
                + Agendar mi cita ahora
              </button>
            </div>
          ) : (
            <>
              <p className="list-guide">
                Toque una cita para ver su pase QR, confirmar asistencia o cancelar.
              </p>
              <div className="list">
                {upcoming.map((appointment) => (
                  <AppointmentCard
                    key={appointment.id}
                    appointment={appointment}
                    practitioner={practitioners.find(
                      (p) => p.id === appointment.practitionerId,
                    )}
                    facility={facilities.find(
                      (f) => f.id === appointment.facilityId,
                    )}
                    onClick={() => onOpen(appointment)}
                  />
                ))}
              </div>
            </>
          )}

          {pastOrCancelled.length > 0 && (
            <>
              <h2 className="section-title">Anteriores</h2>
              <div className="list">
                {pastOrCancelled.map((appointment) => (
                  <AppointmentCard
                    key={appointment.id}
                    appointment={appointment}
                    practitioner={practitioners.find(
                      (p) => p.id === appointment.practitionerId,
                    )}
                    facility={facilities.find(
                      (f) => f.id === appointment.facilityId,
                    )}
                    onClick={() => onOpen(appointment)}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {showTurnModal && token && (
        <div
          className="slot-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="turn-modal-title"
          onClick={() => setShowTurnModal(false)}
        >
          <div
            className="slot-modal-card turn-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="slot-modal-eyebrow">Su turno de hoy</span>
            <h2 id="turn-modal-title" className="turn-modal-code">
              {token.code}
            </h2>
            <p className="slot-modal-subtitle">
              {token.specialty || "Consulta médica"} ·{" "}
              {token.ahead === 0
                ? "Es el próximo"
                : `${token.ahead} personas antes`}
            </p>

            <div className="turn-modal-qr">
              <QRCodeSVG
                value={token.appointmentId ?? token.code}
                size={180}
                level="M"
                bgColor="#ffffff"
                fgColor="#03254c"
              />
            </div>

            <div className="slot-modal-summary">
              {token.practitionerName && (
                <div className="slot-modal-row">
                  <span>Profesional</span>
                  <strong>{token.practitionerName}</strong>
                </div>
              )}
              {token.facilityName && (
                <div className="slot-modal-row">
                  <span>Establecimiento</span>
                  <strong>{token.facilityName}</strong>
                </div>
              )}
              {token.startsAt && (
                <div className="slot-modal-row">
                  <span>Hora</span>
                  <strong>{time(token.startsAt)}</strong>
                </div>
              )}
            </div>

            <div className="slot-modal-actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setShowTurnModal(false)}
              >
                Cerrar
              </button>
              {token.appointmentId && (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    const matched = appointments.find(
                      (a) => a.id === token.appointmentId,
                    );
                    setShowTurnModal(false);
                    if (matched) onOpen(matched);
                  }}
                >
                  Ver cita completa
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function History({
  patientId,
  onBack,
  onOpen,
}: {
  patientId: string;
  onBack: () => void;
  onOpen: (appointment: Appointment) => void;
}) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "done" | "cancelled">("all");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .appointments(patientId)
      .then((list) => {
        if (active) setAppointments(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "No se pudo cargar el historial.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  const history = useMemo(() => {
    const now = Date.now();
    return appointments
      .filter(
        (item) =>
          item.status === "cancelled" ||
          item.status === "fulfilled" ||
          new Date(item.startsAt).getTime() < now,
      )
      .sort(
        (a, b) =>
          new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
      );
  }, [appointments]);

  const finished = history.filter((item) => item.status !== "cancelled");
  const cancelled = history.filter((item) => item.status === "cancelled");
  const visible =
    filter === "cancelled"
      ? cancelled
      : filter === "done"
        ? finished
        : history;

  const statusOf = (item: Appointment) => {
    if (item.status === "cancelled") {
      return { label: "Cancelada", className: "badge--muted" };
    }
    if (item.status === "fulfilled") {
      return { label: "Atendida", className: "badge--accent" };
    }
    if (new Date(item.startsAt).getTime() < Date.now()) {
      return { label: "Finalizada", className: "badge--warn" };
    }
    return { label: "Programada", className: "badge--accent" };
  };

  return (
    <main className="screen">
      <header className="topbar topbar--back">
        <button className="icon-btn" onClick={onBack} aria-label="Volver">
          <IconChevronLeft />
        </button>
        <div className="topbar-title">
          <h1>Historial de citas</h1>
          <span>
            {history.length} registro{history.length === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      <section className="history-stats" aria-label="Resumen del historial">
        <div className="stat">
          <strong>{history.length}</strong>
          <span>Total</span>
        </div>
        <div className="stat">
          <strong>{finished.length}</strong>
          <span>Finalizadas</span>
        </div>
        <div className="stat">
          <strong>{cancelled.length}</strong>
          <span>Canceladas</span>
        </div>
      </section>

      <div className="filter-chips" role="group" aria-label="Filtrar historial">
        <button
          type="button"
          className={`chip ${filter === "all" ? "chip--on" : ""}`}
          onClick={() => setFilter("all")}
        >
          Todas
        </button>
        <button
          type="button"
          className={`chip ${filter === "done" ? "chip--on" : ""}`}
          onClick={() => setFilter("done")}
        >
          Finalizadas
        </button>
        <button
          type="button"
          className={`chip ${filter === "cancelled" ? "chip--on" : ""}`}
          onClick={() => setFilter("cancelled")}
        >
          Canceladas
        </button>
      </div>

      {error && (
        <div className="card error-card" role="alert">
          <p className="error">{error}</p>
          <button
            type="button"
            className="btn btn--soft"
            onClick={() => setReload((value) => value + 1)}
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div
          className="skeleton-list"
          role="status"
          aria-live="polite"
          aria-label="Cargando historial"
        >
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      ) : !error && visible.length === 0 ? (
        <div className="empty empty--guided">
          <strong>
            {filter === "cancelled"
              ? "No tiene citas canceladas"
              : filter === "done"
                ? "Aún no tiene citas finalizadas"
                : "Todavía no hay historial"}
          </strong>
          <p>Sus citas anteriores y canceladas aparecerán aquí.</p>
        </div>
      ) : (
        <div className="list">
          {visible.map((item) => {
            const status = statusOf(item);
            const starts = new Date(item.startsAt);
            return (
              <button
                key={item.id}
                type="button"
                className="card appt history-row"
                onClick={() => onOpen(item)}
              >
                <div className="appt-date">
                  <strong>{starts.getDate()}</strong>
                  <span>
                    {starts
                      .toLocaleDateString("es-VE", { month: "short" })
                      .replace(".", "")}
                  </span>
                  <em>{starts.getFullYear()}</em>
                </div>
                <div className="appt-body">
                  <span className="appt-specialty">
                    {item.practitionerSpecialty ?? "Consulta"}
                  </span>
                  <strong>{item.practitionerName ?? "Profesional asignado"}</strong>
                  <small>
                    {time(item.startsAt)} ·{" "}
                    {item.facilityName ?? "Centro de salud"}
                  </small>
                </div>
                <span className={`badge ${status.className}`}>
                  {status.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </main>
  );
}

type BookStep = "facility" | "specialty" | "schedule";

const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const municipalityOf = (address: string) =>
  address.match(/Municipio\s+([^,]+)/i)?.[1]?.trim() ?? "";

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

const dedupeFacilities = (list: Facility[]) => {
  const seen = new Set<string>();
  return list.filter((item) => {
    // Key by id; fall back to name|address when the API row has no id so
    // id-less rows don't all collapse into a single "" entry.
    const key = item.id || `${normalizeText(item.name)}|${normalizeText(item.address)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

function Book({
  patient,
  onDone,
  onBack,
  onNotify,
}: {
  patient: Patient;
  onDone: (created: Appointment) => void;
  onBack: () => void;
  onNotify: (notice: QueueNotice) => void;
}) {
  const days = useMemo(() => {
    const result: Date[] = [];
    const cursor = new Date();
    while (result.length < 14) {
      result.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }, []);

  const [step, setStep] = useState<BookStep>("facility");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loadingFacilities, setLoadingFacilities] = useState(true);
  const [facility, setFacility] = useState<Facility | null>(null);
  const [specialties, setSpecialties] = useState<SpecialtyGroup[]>([]);
  const [loadingSpecialties, setLoadingSpecialties] = useState(false);
  const [specialty, setSpecialty] = useState<SpecialtyGroup | null>(null);
  const [day, setDay] = useState<Date>(days[0]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [confirmSlotOpen, setConfirmSlotOpen] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [facilityQuery, setFacilityQuery] = useState("");
  // Local immediate value for the search input. Keeps React from rewriting the
  // DOM value while an Android IME composition session is open.
  const [draftFacilityQuery, setDraftFacilityQuery] = useState("");
  const composingRef = useRef(false);
  const [selectedMunicipalityId, setSelectedMunicipalityId] = useState("");
  const [municipalities, setMunicipalities] = useState<
    { id: string; name: string }[]
  >([]);
  const [agendaIds, setAgendaIds] = useState<Set<string>>(() => new Set());
  const [onlyAgenda, setOnlyAgenda] = useState(false);
  const [sortNearest, setSortNearest] = useState(false);
  const [locatingNearest, setLocatingNearest] = useState(false);
  const [facilityPage, setFacilityPage] = useState(1);
  const [facilityTotal, setFacilityTotal] = useState(0);
  const [hasMoreFacilities, setHasMoreFacilities] = useState(false);
  const [loadingMoreFacilities, setLoadingMoreFacilities] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);

  const facilitiesWithMeta = useMemo(() => {
    const byAgenda = (a: Facility, b: Facility) =>
      Number(agendaIds.has(b.id)) - Number(agendaIds.has(a.id));
    const list = userCoords
      ? facilities.map((f) =>
          f.latitude != null && f.longitude != null
            ? {
                ...f,
                distanceKm: haversineKm(userCoords, {
                  lat: f.latitude,
                  lng: f.longitude,
                }),
              }
            : f,
        )
      : [...facilities];
    return list.sort((a, b) => {
      if (sortNearest && userCoords) {
        const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
      }
      return byAgenda(a, b);
    });
  }, [facilities, agendaIds, userCoords, sortNearest]);

  // La consulta diferida evita que cada tecla bloquee el render de la lista
  // mientras el usuario escribe (el valor llega igual, sin saltos).
  const deferredFacilityQuery = useDeferredValue(facilityQuery);

  // Texto normalizado por centro, calculado una vez por cambio de lista: el
  // filtrado por tecla queda en un includes() plano.
  const facilityIndex = useMemo(
    () =>
      facilitiesWithMeta.map((item) => ({
        item,
        haystack: normalizeText(`${item.name} ${item.address}`),
      })),
    [facilitiesWithMeta],
  );

  const filteredFacilities = useMemo(() => {
    const needle = normalizeText(deferredFacilityQuery.trim());
    return facilityIndex
      .filter((entry) => {
        if (onlyAgenda && !agendaIds.has(entry.item.id)) return false;
        if (!needle) return true;
        return entry.haystack.includes(needle);
      })
      .map((entry) => entry.item);
  }, [facilityIndex, deferredFacilityQuery, onlyAgenda, agendaIds]);

  useEffect(() => {
    let active = true;
    api
      .agendaFacilityIds()
      .then((agenda) => {
        if (active) setAgendaIds(new Set(agenda));
      })
      .catch(() => {});
    api
      .municipalities()
      .then((list) => {
        if (active) setMunicipalities(list);
      })
      .catch(() => {});
    getCurrentLocation()
      .then((coords) => {
        if (active && coords) setUserCoords(coords);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingFacilities(true);
    setError("");
    const timer = window.setTimeout(() => {
      api
        .facilitiesPage({
          page: 1,
          limit: 24,
          name: facilityQuery,
          organization: selectedMunicipalityId || undefined,
        })
        .then((res) => {
          if (!active) return;
          const unique = dedupeFacilities(res.results);
          setFacilities(unique);
          setFacilityPage(1);
          setFacilityTotal(res.count);
          setHasMoreFacilities(res.hasMore);
        })
        .catch((err) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar los centros de salud.",
          );
        })
        .finally(() => {
          if (active) setLoadingFacilities(false);
        });
    }, facilityQuery.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [facilityQuery, selectedMunicipalityId]);

  const handleNearestClick = async () => {
    if (sortNearest) {
      setSortNearest(false);
      return;
    }
    setLocatingNearest(true);
    try {
      const coords = userCoords ?? (await getCurrentLocation());
      if (!coords) {
        setError("No se pudo obtener su ubicación. Verifique los permisos de GPS.");
        return;
      }
      setUserCoords(coords);
      setSortNearest(true);
    } finally {
      setLocatingNearest(false);
    }
  };

  const loadMoreFacilities = async () => {
    if (loadingMoreFacilities || !hasMoreFacilities) return;
    setLoadingMoreFacilities(true);
    try {
      const nextPage = facilityPage + 1;
      const res = await api.facilitiesPage({
        page: nextPage,
        limit: 24,
        name: facilityQuery,
        organization: selectedMunicipalityId || undefined,
      });
      setFacilities((prev) => dedupeFacilities([...prev, ...res.results]));
      setFacilityPage(nextPage);
      setFacilityTotal(res.count);
      setHasMoreFacilities(res.hasMore);
    } catch {
      // Ignorar fallo transitorio al paginar
    } finally {
      setLoadingMoreFacilities(false);
    }
  };

  useEffect(() => {
    if (!facility) return;
    let active = true;
    setLoadingSpecialties(true);
    setError("");
    api
      .facilitySpecialties(facility.id)
      .then((list) => {
        if (!active) return;
        setSpecialties(list);
      })
      .catch((err) => {
        if (!active) return;
        setSpecialties([]);
        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar las especialidades.",
        );
      })
      .finally(() => {
        if (active) setLoadingSpecialties(false);
      });
    return () => {
      active = false;
    };
  }, [facility]);

  useEffect(() => {
    if (step !== "schedule" || !facility || !specialty) return;
    let active = true;
    setLoadingSlots(true);
    setError("");
    Promise.all(
      specialty.practitioners.map((doc) => api.slots(facility.id, doc.id, day)),
    )
      .then((lists) => {
        if (!active) return;
        setSlots(lists.flat());
      })
      .catch((err) => {
        if (!active) return;
        setSlots([]);
        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron consultar los horarios.",
        );
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [step, day, facility, specialty]);

  const handleBack = () => {
    if (submitting) return;
    setError("");
    if (step === "facility") {
      onBack();
    } else if (step === "specialty") {
      setSpecialty(null);
      setStep("facility");
    } else if (step === "schedule") {
      setSlot(null);
      setStep("specialty");
    }
  };

  const currentStepNumber =
    step === "facility" ? 1 : step === "specialty" ? 2 : 3;

  const slotDoctor = slot?.practitionerId
    ? specialty?.practitioners.find((doc) => doc.id === slot.practitionerId)
        ?.name
    : undefined;

  const dayIsToday = day.toDateString() === new Date().toDateString();
  const upcomingSlots = (dayIsToday
    ? slots.filter((item) => new Date(item.startsAt).getTime() > Date.now())
    : [...slots]
  ).sort(
    (a, b) =>
      new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );

  const confirm = async () => {
    if (!slot || !facility || submitting) return;
    setError("");
    if (slot.taken >= slot.capacity) {
      setError("Ese cupo se llenó. Elija otro horario.");
      return;
    }
    setSubmitting(true);
    try {
      const conflict = await api.hasConflict(patient.id, slot.startsAt);
      if (conflict) {
        setError("Ya tiene una cita agendada para ese mismo día y hora.");
        return;
      }
      const created = await api.book({
        patientId: patient.id,
        practitionerId: slot.practitionerId ?? "",
        facilityId: facility.id,
        slot,
      });
      void scheduleAppointmentReminders({
        id: created.id,
        startsAt: slot.startsAt,
        facilityName: facility.name,
      });
      onNotify({
        title: "¡Cita agendada!",
        body: `${time(slot.startsAt)} · ${facility.name}. Aquí tiene su pase QR.`,
      });
      onDone(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo agendar la cita.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="screen">
      <header className="topbar topbar--back">
        <button className="icon-btn" onClick={handleBack} aria-label="Volver">
          <IconChevronLeft />
        </button>
        <div className="topbar-title">
          <h1>Agendar cita</h1>
          <span>Paso {currentStepNumber} de 3</span>
        </div>
      </header>

      <ol className="stepper" aria-label="Progreso de la cita">
        <li className={`stepper-item ${currentStepNumber >= 1 ? "stepper-item--on" : ""}`}>
          <span>1</span>
          <strong>Centro</strong>
        </li>
        <li className={`stepper-item ${currentStepNumber >= 2 ? "stepper-item--on" : ""}`}>
          <span>2</span>
          <strong>Especialidad</strong>
        </li>
        <li className={`stepper-item ${currentStepNumber >= 3 ? "stepper-item--on" : ""}`}>
          <span>3</span>
          <strong>Horario</strong>
        </li>
      </ol>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {step === "facility" && (
        <section className="step-section">
          <div className="step-heading">
            <h2>Seleccione el centro de salud</h2>
            <p>Establecimientos públicos habilitados para citas en línea.</p>
          </div>

          {!loadingFacilities && facilities.length > 0 && (
            <div className="facility-filters">
              <div className="search-field">
                <svg
                  className="search-icon"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={draftFacilityQuery}
                  onChange={(event) => {
                    // Mirror keystrokes locally; only propagate to the filter
                    // state once the IME composition session is closed.
                    setDraftFacilityQuery(event.target.value);
                    if (!composingRef.current) {
                      setFacilityQuery(event.target.value);
                    }
                  }}
                  onCompositionStart={() => {
                    composingRef.current = true;
                  }}
                  onCompositionEnd={(event) => {
                    composingRef.current = false;
                    const value = event.currentTarget.value;
                    setDraftFacilityQuery(value);
                    setFacilityQuery(value);
                  }}
                  onBlur={(event) => {
                    // Fallback: if compositionend never fired (keyboard dismissed
                    // mid-word on some Android WebViews), flush the pending value
                    // so draft and filter state can't stay desynced.
                    composingRef.current = false;
                    setFacilityQuery(event.currentTarget.value);
                  }}
                  placeholder="Buscar por centro o municipio"
                  aria-label="Buscar centro de salud"
                />
                <button
                  type="button"
                  className={`search-clear ${
                    draftFacilityQuery ? "" : "search-clear--hidden"
                  }`}
                  onClick={() => {
                    setDraftFacilityQuery("");
                    setFacilityQuery("");
                  }}
                  aria-label="Limpiar búsqueda"
                  aria-hidden={!draftFacilityQuery}
                  tabIndex={draftFacilityQuery ? 0 : -1}
                >
                  ×
                </button>
              </div>

              <div
                className="filter-chips"
                role="group"
                aria-label="Filtros de establecimientos"
              >
                <button
                  type="button"
                  className={`chip ${onlyAgenda ? "chip--on" : ""}`}
                  onClick={() => setOnlyAgenda((value) => !value)}
                >
                  Con agenda (
                  {facilities.filter((item) => agendaIds.has(item.id)).length})
                </button>
                <button
                  type="button"
                  className={`chip ${sortNearest ? "chip--on" : ""}`}
                  disabled={locatingNearest}
                  onClick={() => void handleNearestClick()}
                >
                  {locatingNearest ? "Ubicando..." : "Más cercanos"}
                </button>
              </div>

              {municipalities.length > 0 && (
                <select
                  aria-label="Filtrar por municipio"
                  className="text-input"
                  value={selectedMunicipalityId}
                  onChange={(e) => setSelectedMunicipalityId(e.target.value)}
                >
                  <option value="">Todos los municipios</option>
                  {municipalities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}

              <p className="results-count" aria-live="polite">
                {filteredFacilities.length === 0
                  ? "Sin resultados"
                  : `${filteredFacilities.length} centro${
                      filteredFacilities.length === 1 ? "" : "s"
                    }`}
                {filteredFacilities.length > 0 &&
                filteredFacilities.length !== facilities.length
                  ? ` de ${facilities.length}`
                  : ""}
              </p>
            </div>
          )}

          {loadingFacilities ? (
            <div
              className="skeleton-list"
              role="status"
              aria-live="polite"
              aria-label="Cargando establecimientos"
            >
              <div className="skeleton-card" />
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </div>
          ) : facilities.length === 0 ? (
            <p className="empty">
              No hay establecimientos públicos disponibles en este momento.
            </p>
          ) : filteredFacilities.length === 0 ? (
            <div className="empty empty--guided">
              <strong>No encontramos centros con ese criterio</strong>
              <p>Pruebe con otro nombre o quite los filtros.</p>
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => {
                  setDraftFacilityQuery("");
                  setFacilityQuery("");
                  setSelectedMunicipalityId("");
                  setOnlyAgenda(false);
                  setSortNearest(false);
                }}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <>
              <div className="choice-list">
                {filteredFacilities.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="card choice-card"
                    onClick={() => {
                      setFacility(item);
                      setSpecialty(null);
                      setSlot(null);
                      setStep("specialty");
                    }}
                  >
                    <div className="choice-body">
                      <div className="facility-top">
                        <strong>{item.name}</strong>
                        <span className="facility-badges">
                          {agendaIds.has(item.id) && (
                            <span className="badge badge--accent">
                              Con agenda
                            </span>
                          )}
                          {typeof item.distanceKm === "number" && (
                            <span className="badge badge--muted">
                              {item.distanceKm.toFixed(1).replace(".", ",")} km
                            </span>
                          )}
                        </span>
                      </div>
                      <span>{item.address}</span>
                    </div>
                    <span className="chevron" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
              </div>

              {hasMoreFacilities && (
                <button
                  type="button"
                  className="btn btn--soft"
                  disabled={loadingMoreFacilities}
                  onClick={() => void loadMoreFacilities()}
                >
                  {loadingMoreFacilities
                    ? "Cargando más centros..."
                    : `Cargar más centros (${Math.max(0, facilityTotal - facilities.length)} restantes)`}
                </button>
              )}
            </>
          )}
        </section>
      )}

      {step === "specialty" && facility && (
        <section className="step-section">
          <div className="step-heading">
            <h2>Elija la especialidad</h2>
            <p>
              Especialidades con agenda abierta en{" "}
              <strong>{facility.name}</strong>.
            </p>
          </div>
          {loadingSpecialties ? (
            <div
              className="skeleton-list"
              role="status"
              aria-live="polite"
              aria-label="Cargando especialidades"
            >
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </div>
          ) : specialties.length === 0 ? (
            <div className="empty empty--guided">
              <strong>Este centro aún no tiene agenda pública</strong>
              <p>
                No hay especialidades con horarios habilitados aquí. Puede
                elegir otro centro de salud.
              </p>
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => {
                  setSpecialty(null);
                  setStep("facility");
                }}
              >
                Elegir otro centro
              </button>
            </div>
          ) : (
            <>
              <p className="results-count">
                {specialties.length} especialidad
                {specialties.length === 1 ? "" : "es"} disponible
                {specialties.length === 1 ? "" : "s"}
              </p>
              <div className="choice-list">
                {specialties.map((group) => (
                  <button
                    key={group.name}
                    type="button"
                    className="card choice-card doctor-card"
                    onClick={() => {
                      setSpecialty(group);
                      setSlot(null);
                      setStep("schedule");
                    }}
                  >
                    <span className="doctor-avatar" aria-hidden="true">
                      {initialsOf(group.name)}
                    </span>
                    <div className="choice-body">
                      <strong>{group.name}</strong>
                      <span>
                        {group.practitioners.length} especialista
                        {group.practitioners.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <span className="chevron" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {step === "schedule" && facility && specialty && (
        <section className="step-section">
          <div className="step-summary">
            <span className="badge badge--accent">{specialty.name}</span>
            <span>{facility.name}</span>
          </div>

          <div className="field">
            <span>Día</span>
            <div className="chips chips--scroll">
              {days.map((date) => (
                <button
                  key={date.toISOString()}
                  type="button"
                  className={`chip ${date.toDateString() === day.toDateString() ? "chip--on" : ""}`}
                  onClick={() => {
                    setDay(date);
                    setSlot(null);
                  }}
                >
                  {dayLabel(date)}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>Hora de inicio disponible</span>
            {loadingSlots ? (
              <div
                className="slots-skeleton"
                role="status"
                aria-live="polite"
                aria-label="Buscando horarios disponibles"
              >
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="skeleton-chip" />
                ))}
              </div>
            ) : upcomingSlots.length === 0 ? (
              <div className="empty empty--guided">
                <strong>
                  {dayIsToday
                    ? "No quedan horarios para hoy"
                    : "No hay cupos ese día"}
                </strong>
                <p>
                  {dayIsToday
                    ? "Pruebe con mañana u otro día del calendario."
                    : "Pruebe con otro día del calendario."}
                </p>
              </div>
            ) : (
              <div className="slot-periods">
                {[
                  { key: "morning", label: "Mañana", from: 0, to: 12 },
                  { key: "afternoon", label: "Tarde", from: 12, to: 24 },
                ].map((period) => {
                  const items = upcomingSlots.filter((item) => {
                    const hour = new Date(item.startsAt).getHours();
                    return hour >= period.from && hour < period.to;
                  });
                  if (items.length === 0) return null;
                  return (
                    <div key={period.key} className="slot-period">
                      <span className="slot-period-title">{period.label}</span>
                      <div className="slots">
                        {items.map((item) => {
                          const full = item.taken >= item.capacity;
                          const disabled = full || submitting;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => {
                                setSlot(item);
                                setConfirmSlotOpen(true);
                                if (error) setError("");
                              }}
                              className={`slot ${
                                slot?.id === item.id ? "slot--on" : ""
                              }`}
                            >
                              <strong>{time(item.startsAt)}</strong>
                              <small>
                                {full
                                  ? "Lleno"
                                  : `${item.capacity - item.taken} cupos`}
                              </small>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {slot && !loadingSlots && (
            <div className="card assigned-card">
              <span className="assigned-label">Resumen de la cita</span>
              <strong>{slotDoctor ?? specialty.name}</strong>
              <small>
                {specialty.name} · {facility.name}
              </small>
              <small className="assigned-when">
                {dayLabel(day)} · {time(slot.startsAt)}
              </small>
            </div>
          )}

          <button
            className="btn btn--primary btn--floating"
            disabled={!slot || loadingSlots || submitting}
            onClick={() => setConfirmSlotOpen(true)}
          >
            {submitting ? (
              <>
                <Spinner />
                <span>Agendando cita...</span>
              </>
            ) : slot ? (
              `Confirmar ${time(slot.startsAt)}`
            ) : (
              "Elija un horario"
            )}
          </button>

          {confirmSlotOpen && slot && (
            <div
              className="slot-modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="slot-confirm-title"
              onClick={(e) => {
                if (e.target === e.currentTarget && !submitting) {
                  setConfirmSlotOpen(false);
                }
              }}
            >
              <div className="slot-modal-card">
                <h3 id="slot-confirm-title">Confirmar cita médica</h3>
                <div className="slot-modal-details">
                  <strong>{facility.name}</strong>
                  <span>{specialty.name}</span>
                  <span>{slotDoctor ?? "Profesional disponible"}</span>
                  <span>
                    {dayLabel(day)} · {time(slot.startsAt)}
                  </span>
                </div>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <div className="slot-modal-actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={submitting}
                    onClick={() => void confirm()}
                  >
                    {submitting ? (
                      <>
                        <Spinner />
                        <span>Agendando cita...</span>
                      </>
                    ) : (
                      <span>Confirmar cita</span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn--soft"
                    disabled={submitting}
                    onClick={() => setConfirmSlotOpen(false)}
                  >
                    Elegir otro horario
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function Detail({
  appointment,
  patient,
  onBack,
  onCancelled,
  onNotify,
  onBook,
}: {
  appointment: Appointment;
  patient: Patient;
  onBack: () => void;
  onCancelled: () => void;
  onNotify: (notice: QueueNotice) => void;
  onBook?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingAttendance, setConfirmingAttendance] = useState(false);
  const [confirmed, setConfirmed] = useState(
    Boolean(appointment.attendanceConfirmed),
  );
  const [error, setError] = useState("");

  const doctorName = appointment.practitionerName ?? "Profesional asignado";
  const specialty = appointment.practitionerSpecialty ?? "Consulta médica";
  const facilityName = appointment.facilityName ?? "Establecimiento";
  const facilityAddress =
    appointment.facilityAddress ?? "Dirección disponible en recepción";

  const handleConfirmAttendance = async () => {
    if (confirmingAttendance || confirmed) return;
    setConfirmingAttendance(true);
    try {
      await api.confirmAttendance(appointment.id);
      setConfirmed(true);
      onNotify({
        title: "Asistencia confirmada",
        body: "Su lugar quedó asegurado para esta cita.",
      });
    } finally {
      setConfirmingAttendance(false);
    }
  };

  const handleCancel = async () => {
    if (cancelling) return;
    setCancelling(true);
    setError("");
    try {
      await api.cancel(patient.id, appointment.id);
      onNotify({
        title: "Cita cancelada",
        body: "El cupo fue liberado correctamente.",
      });
      onCancelled();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cancelar la cita.",
      );
    } finally {
      setCancelling(false);
    }
  };

  const qrPayload = appointment.id;

  const starts = new Date(appointment.startsAt);
  const isPast = starts.getTime() < Date.now();
  const isBooked = appointment.status === "booked";
  const canCancel = isBooked && !isPast;
  const showQr = isBooked;
  const status = !isBooked
    ? appointment.status === "cancelled"
      ? { label: "Cancelada", className: "badge--muted" }
      : { label: "Atendida", className: "badge--accent" }
    : isPast
      ? { label: "Finalizada", className: "badge--warn" }
      : { label: "Programada", className: "badge--accent" };

  return (
    <main className="screen">
      <header className="topbar topbar--back">
        <button className="icon-btn" onClick={onBack} aria-label="Volver">
          <IconChevronLeft />
        </button>
        <div className="topbar-title">
          <h1>Mi cita</h1>
          <span>{status.label}</span>
        </div>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="card ticket">
        <div className="ticket-top">
          <div className="ticket-date">
            <span>{longDate(appointment.startsAt)}</span>
            <strong>{time(appointment.startsAt)}</strong>
          </div>
          <span className={`badge ${status.className}`}>{status.label}</span>
        </div>

        <div className="ticket-perforation" aria-hidden="true" />

        <div className="ticket-body">
          <div className="ticket-row">
            <span>Profesional</span>
            <strong>{doctorName}</strong>
          </div>
          <div className="ticket-row">
            <span>Especialidad</span>
            <strong>{specialty}</strong>
          </div>
          <div className="ticket-row">
            <span>Establecimiento</span>
            <strong>{facilityName}</strong>
          </div>
          <div className="ticket-row">
            <span>Dirección</span>
            <strong>{facilityAddress}</strong>
          </div>
        </div>
      </section>

      {showQr && (
        <section className="card qr-card" aria-label="Código QR de la cita">
          <span className="qr-label">Pase de cita · Código QR</span>
          <div className="qr-frame">
            <QRCodeSVG
              value={qrPayload}
              size={210}
              level="M"
              bgColor="#ffffff"
              fgColor="#03254c"
            />
          </div>
          <p className="qr-hint">
            Muestre este código al llegar al centro de salud.
          </p>
          <span className="qr-code-id">
            Código: {appointment.id.slice(0, 8).toUpperCase()}
            {appointment.tokenCode
              ? ` · ${appointment.tokenCode}`
              : appointment.tokenNumber
                ? ` · Turno ${appointment.tokenNumber}`
                : ""}
          </span>
        </section>
      )}

      {isBooked && !isPast && (
        <section
          className={`card attendance-card ${confirmed ? "attendance-card--ok" : ""}`}
        >
          <div className="attendance-copy">
            <strong>
              {confirmed ? "Asistencia confirmada" : "Confirme su asistencia"}
            </strong>
            <p>
              {confirmed
                ? "Gracias. Su lugar está asegurado y le avisaremos cuando falte poco."
                : "Confirme su asistencia antes de acudir al establecimiento."}
            </p>
          </div>
          {!confirmed && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={confirmingAttendance}
              onClick={() => void handleConfirmAttendance()}
            >
              {confirmingAttendance ? (
                <>
                  <Spinner />
                  <span>Confirmando...</span>
                </>
              ) : (
                <span>Confirmar asistencia</span>
              )}
            </button>
          )}
        </section>
      )}

      {!isBooked && (
        <section className="card status-note">
          <div>
            <strong>
              {appointment.status === "cancelled"
                ? "Esta cita fue cancelada"
                : "Esta cita ya se realizó"}
            </strong>
            <p>
              {appointment.status === "cancelled"
                ? "El cupo fue liberado. Puede agendar una nueva cita cuando lo necesite."
                : "Puede agendar una nueva cita cuando lo necesite."}
            </p>
          </div>
        </section>
      )}

      {isBooked && isPast && (
        <section className="card status-note">
          <div>
            <strong>Esta cita ya pasó</strong>
            <p>Si no asistió, puede agendar una nueva cita.</p>
          </div>
        </section>
      )}

      <div className="detail-actions">
        {canCancel &&
          (confirming ? (
            <div className="card confirm">
              <p>¿Seguro que desea cancelar esta cita?</p>
              <div className="confirm-actions">
                <button
                  className="btn"
                  disabled={cancelling}
                  onClick={() => setConfirming(false)}
                >
                  No, mantener
                </button>
                <button
                  className="btn btn--danger"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                >
                  {cancelling ? (
                    <>
                      <Spinner />
                      <span>Cancelando...</span>
                    </>
                  ) : (
                    <span>Sí, cancelar</span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setConfirming(true)}
            >
              Cancelar cita
            </button>
          ))}

        {!isBooked && onBook && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={onBook}
          >
            Agendar otra cita
          </button>
        )}

        <button type="button" className="btn btn--soft" onClick={onBack}>
          Volver a mis citas
        </button>
      </div>
    </main>
  );
}

function KioskCheckIn({
  patient,
  initialAppointment,
  onLogout,
  onNotify,
}: {
  patient: Patient;
  initialAppointment: Appointment | null;
  onLogout: () => void;
  onNotify: (notice: QueueNotice) => void;
}) {
  const [loading, setLoading] = useState(!initialAppointment);
  const [todayAppt, setTodayAppt] = useState<Appointment | null>(
    initialAppointment,
  );
  const [nextFutureAppt, setNextFutureAppt] = useState<Appointment | null>(null);
  const isTodayAppt = todayAppt ? isToday(todayAppt.startsAt) : false;
  const isFutureAppt =
    todayAppt != null &&
    !isTodayAppt &&
    new Date(todayAppt.startsAt).getTime() > Date.now();
  const [choosingDelivery, setChoosingDelivery] = useState(
    Boolean(initialAppointment?.attendanceConfirmed && isToday(initialAppointment.startsAt)),
  );
  const [confirming, setConfirming] = useState(false);
  const [ticket, setTicket] = useState<KioskConfirmResult | null>(null);
  const [error, setError] = useState("");
  const [printerConfigOpen, setPrinterConfigOpen] = useState(false);
  const onSecretLogoTap = useSecretTap(() => setPrinterConfigOpen(true));

  useEffect(() => {
    if (initialAppointment) return;
    let active = true;
    setLoading(true);
    api
      .appointments(patient.id)
      .then((list) => {
        if (!active) return;
        const found =
          list.find((a) => a.status === "booked" && isToday(a.startsAt)) ??
          null;
        setTodayAppt(found);
        if (!found) {
          const upcoming = list
            .filter(
              (a) =>
                a.status === "booked" &&
                !isToday(a.startsAt) &&
                new Date(a.startsAt).getTime() > Date.now(),
            )
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
          setNextFutureAppt(upcoming ?? null);
        }
        if (found?.attendanceConfirmed) {
          setChoosingDelivery(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "No se pudieron consultar sus citas.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [patient.id, initialAppointment]);

  const printTicketDirect = useCallback(
    async (res: KioskConfirmResult) => {
      if (!todayAppt) return;
      const savedBt = loadSavedBtPrinter();
      if (savedBt && isBtPrinterSupported()) {
        const qrPayload =
          res.tokenId && res.queueId
            ? JSON.stringify({ tokenId: res.tokenId, queueId: res.queueId })
            : todayAppt.id;
        await printEscPosViaBluetoothAsync(savedBt.address, {
          facility: todayAppt.facilityName ?? "Centro de Salud",
          date: longDate(todayAppt.startsAt),
          turnCode: res.tokenCode,
          patientName: patient.name,
          practitionerName: todayAppt.practitionerName ?? "Por asignar",
          appointmentCode: todayAppt.id,
          qrPayload,
        });
        return;
      }
      if (KIOSK_PRINT_URL) {
        const response = await fetch(KIOSK_PRINT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            facility: todayAppt.facilityName ?? "Centro de Salud",
            date: longDate(todayAppt.startsAt),
            turnCode: res.tokenCode,
            turnNumber: res.tokenNumber,
            patientName: patient.name,
            practitionerName: todayAppt.practitionerName ?? "Por asignar",
          }),
        });
        if (!response.ok) {
          throw new Error("No se pudo imprimir en la impresora del tótem.");
        }
        return;
      }
      window.setTimeout(() => window.print(), 200);
    },
    [todayAppt, patient.name],
  );

  const handleDelivery = async (delivery: "print" | "digital") => {
    if (!todayAppt || !isTodayAppt || confirming) return;
    setError("");
    setConfirming(true);
    try {
      const res = await api.kioskConfirm(todayAppt.id, delivery);
      setTicket(res);
      if (delivery === "print") {
        await printTicketDirect(res);
      } else {
        onNotify({
          title: "Turno enviado",
          body: res.emailSent
            ? `Turno ${res.tokenCode} enviado a su correo y a su App SIGMED Móvil.`
            : `Turno ${res.tokenCode} enviado a su App SIGMED Móvil.`,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo confirmar la cita.",
      );
    } finally {
      setConfirming(false);
    }
  };

  return (
    <main className="login-backdrop">
      <div className="login-shell">
        <section className="login-card login-card--animate">
          <div className="login-top">
            <div onClick={onSecretLogoTap} style={{ display: "inline-flex" }}>
              <Logo />
            </div>
            <button type="button" className="back-pill" onClick={onLogout}>
              Salir
            </button>
          </div>

          {loading ? (
            <div className="loading-box" role="status" aria-live="polite">
              <Spinner />
              <span>Buscando su cita de hoy...</span>
            </div>
          ) : ticket && todayAppt ? (
            <div className="kiosk-ticket">
              <header className="login-header">
                <h1>¡Turno listo!</h1>
                <p>
                  {ticket.delivery === "print"
                    ? "Retire su ticket impreso y espere su llamado."
                    : "Enviamos este turno a su correo electrónico."}
                </p>
              </header>

              <div className="ticket-print-area">
                <p className="ticket-facility">
                  {todayAppt.facilityName ?? "Centro de Salud"}
                </p>
                <p className="ticket-date">
                  {new Date(todayAppt.startsAt).toLocaleDateString("es-VE", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <div className="ticket-rule" />
                <p className="ticket-turn">{ticket.tokenCode}</p>
                <div className="ticket-rule" />
                <div className="ticket-rows">
                  <p>
                    <strong>Turno:</strong> {ticket.tokenCode}
                  </p>
                  <p>
                    <strong>Paciente:</strong> {patient.name}
                  </p>
                  <p>
                    <strong>Especialista:</strong>{" "}
                    {todayAppt.practitionerName ?? "Por asignar"}
                  </p>
                  <p>
                    <strong>Fecha:</strong>{" "}
                    {new Date(todayAppt.startsAt).toLocaleDateString("es-VE", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <div className="ticket-qr">
                  <QRCodeSVG
                    value={
                      ticket.tokenId && ticket.queueId
                        ? JSON.stringify({
                            tokenId: ticket.tokenId,
                            queueId: ticket.queueId,
                          })
                        : todayAppt.id
                    }
                    size={120}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#000000"
                  />
                </div>
              </div>

              <div className="welcome-actions no-print">
                <button
                  type="button"
                  className="btn"
                  onClick={() => void printTicketDirect(ticket)}
                >
                  Volver a imprimir
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={onLogout}
                >
                  Finalizar
                </button>
              </div>
            </div>
          ) : todayAppt ? (
            <>
              <header className="login-header">
                <h1>Hola, {patient.name.split(" ")[0]}</h1>
                <p>
                  {isTodayAppt
                    ? "Tiene una cita programada para hoy:"
                    : "Esta cita no corresponde al día de hoy:"}
                </p>
              </header>

              <div className="card detail-card">
                {todayAppt.attendanceConfirmed && (
                  <span
                    className="badge badge--accent"
                    style={{ marginBottom: 8, display: "inline-flex" }}
                  >
                    Asistencia confirmada desde la app
                    {todayAppt.tokenCode ? ` · ${todayAppt.tokenCode}` : ""}
                  </span>
                )}
                <p className="detail-date">{longDate(todayAppt.startsAt)}</p>
                <strong className="detail-time">{time(todayAppt.startsAt)}</strong>
                <div className="detail-rows">
                  <div>
                    <span>Especialista</span>
                    <strong>{todayAppt.practitionerName ?? "Por asignar"}</strong>
                  </div>
                  <div>
                    <span>Especialidad</span>
                    <strong>{todayAppt.practitionerSpecialty ?? "Consulta"}</strong>
                  </div>
                  <div>
                    <span>Centro</span>
                    <strong>{todayAppt.facilityName ?? "Establecimiento"}</strong>
                  </div>
                </div>
              </div>

              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}

              {!isTodayAppt ? (
                <>
                  <p className="error" role="alert">
                    {isFutureAppt
                      ? `Esta cita es para el ${longDate(todayAppt.startsAt)}. Solo puede generar su turno el mismo día de la cita.`
                      : `Esta cita era para el ${longDate(todayAppt.startsAt)} y ya venció.`}
                  </p>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={onLogout}
                  >
                    Finalizar
                  </button>
                </>
              ) : !choosingDelivery ? (
                <button
                  type="button"
                  className="welcome-btn welcome-btn--primary"
                  onClick={() => setChoosingDelivery(true)}
                >
                  <div className="welcome-btn-text">
                    <strong>Confirmar asistencia</strong>
                    <span>Generar su turno para la cola de atención</span>
                  </div>
                  <span className="welcome-btn-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              ) : (
                <div className="welcome-actions">
                  <button
                    type="button"
                    className="welcome-btn welcome-btn--primary"
                    disabled={confirming}
                    onClick={() => void handleDelivery("print")}
                  >
                    <div className="welcome-btn-text">
                      <strong>Imprimir turno</strong>
                      <span>Entregar ticket en papel</span>
                    </div>
                    <span className="welcome-btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>

                  <button
                    type="button"
                    className="welcome-btn welcome-btn--secondary"
                    disabled={confirming}
                    onClick={() => void handleDelivery("digital")}
                  >
                    <div className="welcome-btn-text">
                      <strong>Enviar en digital</strong>
                      <span>Recibir su turno por correo</span>
                    </div>
                    <span className="welcome-btn-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <header className="login-header">
                <h1>Hola, {patient.name.split(" ")[0]}</h1>
                <p>No tiene citas programadas para el día de hoy.</p>
              </header>

              {error ? (
                <p className="error" role="alert">
                  {error}
                </p>
              ) : nextFutureAppt ? (
                <p className="field-hint">
                  Su próxima cita es el{" "}
                  <strong>{longDate(nextFutureAppt.startsAt)}</strong> a las{" "}
                  <strong>{time(nextFutureAppt.startsAt)}</strong>. Solo puede
                  generar su turno en el tótem el mismo día de la cita.
                </p>
              ) : (
                <p className="field-hint">
                  Si necesita agendar una cita, puede hacerlo desde la app móvil
                  o en recepción.
                </p>
              )}

              <button
                type="button"
                className="btn btn--primary"
                onClick={onLogout}
              >
                Finalizar
              </button>
            </>
          )}
        </section>
      </div>
      <BtPrinterConfigModal
        open={printerConfigOpen}
        onClose={() => setPrinterConfigOpen(false)}
      />
    </main>
  );
}

export default function App() {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [booting, setBooting] = useState(!isDemo);
  const [screen, setScreen] = useState<Screen>("login");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [toast, setToast] = useState<QueueNotice | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((notice: QueueNotice) => {
    setToast(notice);
    if (notice.urgent) {
      void notifyNow(notice.title, notice.body);
    }
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  useEffect(() => {
    if (isDemo) return;
    let active = true;
    api
      .restoreSession()
      .then((restored) => {
        if (active && restored) {
          setPatient(restored);
          setScreen("home");
        }
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!IS_KIOSK || !patient) return;
    let timer = 0;
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        api.logout();
        setPatient(null);
        setSelected(null);
        setScreen("login");
      }, KIOSK_IDLE_MS);
    };
    reset();
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [patient]);

  useEffect(() => {
    document.documentElement.dataset.screen = screen;
  }, [screen]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  if (booting) {
    return (
      <main className="login-backdrop">
        <div className="login-shell">
          <div className="login-card">
            <div className="loading-box" role="status" aria-live="polite">
              <Spinner />
              <span>Conectando con SIGMED...</span>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!patient) {
    if (IS_KIOSK) {
      return (
        <KioskLogin
          onLogin={(value) => {
            setPatient(value);
            setScreen("home");
          }}
          onQrLogin={(value, appointment) => {
            setPatient(value);
            setSelected(appointment);
            setScreen("home");
          }}
        />
      );
    }
    return isDemo ? (
      <DemoLogin
        onLogin={(value) => {
          setPatient(value);
          setScreen("home");
        }}
      />
    ) : (
      <LiveLogin
        onLogin={(value) => {
          setPatient(value);
          setScreen("home");
        }}
      />
    );
  }

  return (
    <>
      <Toast notice={toast} onClose={() => setToast(null)} />
      {IS_KIOSK ? (
        <KioskCheckIn
          patient={patient}
          initialAppointment={selected}
          onNotify={showToast}
          onLogout={() => {
            api.logout();
            setPatient(null);
            setSelected(null);
            setScreen("login");
          }}
        />
      ) : screen === "book" ? (
        <Book
          patient={patient}
          onBack={() => setScreen("home")}
          onDone={(created) => {
            setSelected(created);
            setScreen("detail");
          }}
          onNotify={showToast}
        />
      ) : screen === "detail" && selected ? (
        <Detail
          appointment={selected}
          patient={patient}
          onBack={() => setScreen("home")}
          onCancelled={() => setScreen("home")}
          onNotify={showToast}
          onBook={() => setScreen("book")}
        />
      ) : screen === "history" ? (
        <History
          patientId={patient.id}
          onBack={() => setScreen("home")}
          onOpen={(appointment) => {
            setSelected(appointment);
            setScreen("detail");
          }}
        />
      ) : (
        <Home
          patient={patient}
          onBook={() => setScreen("book")}
          onHistory={() => setScreen("history")}
          onNotify={showToast}
          onLogout={() => {
            api.logout();
            setPatient(null);
            setSelected(null);
            setScreen("login");
          }}
          onOpen={(appointment) => {
            setSelected(appointment);
            setScreen("detail");
          }}
        />
      )}
    </>
  );
}

export { normalizeCedula };
