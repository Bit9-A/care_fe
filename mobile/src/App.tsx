import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

import {
  api,
  isDemo,
  normalizeCedula,
  type Appointment,
  type Facility,
  type Patient,
  type Practitioner,
  type Slot,
} from "./api";
import { useQueuePosition, type QueueNotice } from "./hooks/useQueuePosition";
import {
  getCurrentLocation,
  haversineKm,
  notifyNow,
  scheduleAppointmentReminders,
} from "./native";

type Screen = "login" | "home" | "book" | "detail";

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
      <img src="/logo.png" alt="SPNS Táchira" className="brand-logo" />
      <div>
        <strong>SPNS</strong>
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
            <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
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

type LiveLoginStep =
  | "password"
  | "email"
  | "otp"
  | "set_password"
  | "pick"
  | "register";

function LiveLogin({ onLogin }: { onLogin: (patient: Patient) => void }) {
  const [step, setStep] = useState<LiveLoginStep>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [patients, setPatients] = useState<Patient[]>([]);
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<"female" | "male">("female");
  const [birthDate, setBirthDate] = useState("1990-01-01");
  const [address, setAddress] = useState("Táchira, Venezuela");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const finishAuthWithPatients = (list: Patient[]) => {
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
    if (!email.includes("@") || !password) {
      setError("Ingrese su correo electrónico y contraseña.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const list = await api.loginWithPassword(email, password);
      finishAuthWithPatients(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Credenciales incorrectas.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (!email.includes("@")) {
      setError("Ingrese un correo electrónico válido.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await api.sendEmailOtp(email, phone);
      setStep("otp");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo enviar el código.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (otp.trim().length !== 6) {
      setError("Ingrese el código de 6 dígitos enviado a su correo.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const result = await api.verifyEmailOtp(email, otp, phone);
      setPatients(result.patients);
      if (!result.hasPassword) {
        setStep("set_password");
        return;
      }
      finishAuthWithPatients(result.patients);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Código inválido o vencido.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await api.setPassword(password);
      finishAuthWithPatients(patients);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la contraseña.",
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
      <div className="login-shell">
        {step === "password" && (
          <form className="login-card" onSubmit={handlePasswordLogin} noValidate>
            <header className="login-header">
              <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
              <h1>Sus citas médicas</h1>
              <p>
                Ingrese en segundos para agendar su cita y obtener su pase QR.
              </p>
            </header>

            <div className="auth-tabs" role="tablist" aria-label="Modo de ingreso">
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="auth-tab auth-tab--on"
              >
                Ya tengo clave
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="auth-tab"
                disabled={loading}
                onClick={() => {
                  setError("");
                  setPassword("");
                  setStep("email");
                }}
              >
                Soy nuevo / Código
              </button>
            </div>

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
              <span>Contraseña</span>
              <input
                className="text-input"
                type="password"
                placeholder="••••••••"
                value={password}
                disabled={loading}
                onChange={(e) => {
                  setPassword(e.target.value);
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
                  <span>Ingresando...</span>
                </>
              ) : (
                <span>Ingresar</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              disabled={loading}
              onClick={() => {
                setError("");
                setPassword("");
                setStep("email");
              }}
            >
              Primera vez o ingresar con código al correo
            </button>
          </form>
        )}

        {step === "email" && (
          <form className="login-card" onSubmit={handleSendEmailOtp} noValidate>
            <header className="login-header">
              <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
              <h1>Acceso por correo</h1>
              <p>
                Le enviaremos un código de 6 dígitos a su correo. Si es su
                primera vez, luego podrá crear una contraseña.
              </p>
            </header>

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
              <span>Teléfono móvil (solo si es su primera vez)</span>
              <input
                className="text-input"
                type="tel"
                inputMode="tel"
                placeholder="Ej. 04141234567"
                value={phone}
                disabled={loading}
                onChange={(e) => {
                  setPhone(e.target.value);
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
                  <span>Enviando código...</span>
                </>
              ) : (
                <span>Enviar código al correo</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              disabled={loading}
              onClick={() => {
                setError("");
                setStep("password");
              }}
            >
              Ya tengo contraseña
            </button>
          </form>
        )}

        {step === "otp" && (
          <form className="login-card" onSubmit={handleVerifyEmailOtp} noValidate>
            <header className="login-header">
              <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
              <h1>Verificar correo</h1>
              <p>Ingrese el código de 6 dígitos enviado a {email}.</p>
            </header>

            <label className="field">
              <span>Código de verificación</span>
              <input
                className="text-input text-input--code"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={otp}
                disabled={loading}
                onChange={(e) => {
                  setOtp(e.target.value);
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
                <span>Verificar código</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              disabled={loading}
              onClick={() => {
                setError("");
                setOtp("");
                setStep("email");
              }}
            >
              Cambiar correo
            </button>
          </form>
        )}

        {step === "set_password" && (
          <form className="login-card" onSubmit={handleSetPassword} noValidate>
            <header className="login-header">
              <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
              <h1>Cree su contraseña</h1>
              <p>
                Para sus próximos ingresos podrá entrar directo con su correo y
                contraseña sin esperar códigos.
              </p>
            </header>

            <label className="field">
              <span>Nueva contraseña (mínimo 8 caracteres)</span>
              <input
                className="text-input"
                type="password"
                placeholder="••••••••"
                value={password}
                disabled={loading}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError("");
                }}
              />
            </label>

            <label className="field">
              <span>Confirmar contraseña</span>
              <input
                className="text-input"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                disabled={loading}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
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
                  <span>Guardando...</span>
                </>
              ) : (
                <span>Guardar contraseña</span>
              )}
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              disabled={loading}
              onClick={() => finishAuthWithPatients(patients)}
            >
              Omitir por ahora
            </button>
          </form>
        )}

        {step === "pick" && (
          <div className="login-card">
            <header className="login-header">
              <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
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
              className="btn btn--ghost"
              onClick={() => setStep("register")}
            >
              + Registrar otro paciente
            </button>
          </div>
        )}

        {step === "register" && (
          <form className="login-card" onSubmit={handleRegister} noValidate>
            <header className="login-header">
              <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
              <h1>Complete sus datos</h1>
              <p>Solo la primera vez para poder agendar su cita.</p>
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
            {appointment.tokenNumber ? `Turno ${appointment.tokenNumber}` : "Hoy"}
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

function Home({
  patient,
  onBook,
  onOpen,
  onNotify,
  onLogout,
}: {
  patient: Patient;
  onBook: () => void;
  onOpen: (appointment: Appointment) => void;
  onNotify: (notice: QueueNotice) => void;
  onLogout: () => void;
}) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [practitioners, setPractitioners] = useState<Practitioner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const token = useQueuePosition(patient.id, onNotify);
  const [demoStep, setDemoStep] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api.appointments(patient.id),
      api.facilities(),
      isDemo ? api.practitioners() : Promise.resolve([]),
    ])
      .then(([appts, facs, docs]) => {
        if (!active) return;
        setAppointments(appts);
        setFacilities(facs);
        setPractitioners(docs);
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
          <div className="welcome-strip">
            <h1>Hola, {patient.name.split(" ")[0]}</h1>
            <p>
              Aquí puede ver sus citas, confirmar asistencia o agendar una nueva.
            </p>
          </div>

          {token && (
            <section className="token-card">
              <div>
                <p>Su turno de hoy</p>
                <strong>{token.number}</strong>
              </div>
              <div className="token-meta">
                <span>Esperando</span>
                <small>
                  {token.ahead === 0
                    ? "Es el próximo"
                    : `${token.ahead} personas antes`}
                </small>
              </div>
            </section>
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

          <button className="btn btn--primary btn--floating" onClick={onBook}>
            + Agendar cita
          </button>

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

          <h2 className="section-title">Próximas citas</h2>

          {loading ? (
            <div className="loading-box" role="status" aria-live="polite">
              <Spinner />
              <span>Cargando sus citas...</span>
            </div>
          ) : upcoming.length === 0 ? (
            <div className="empty empty--guided">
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
    </main>
  );
}

type BookStep = "facility" | "practitioner" | "schedule";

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
    while (result.length < 10) {
      if (cursor.getDay() !== 0 && cursor.getDay() !== 6) {
        result.push(new Date(cursor));
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }, []);

  const [step, setStep] = useState<BookStep>("facility");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loadingFacilities, setLoadingFacilities] = useState(true);
  const [facility, setFacility] = useState<Facility | null>(null);
  const [practitioners, setPractitioners] = useState<Practitioner[]>([]);
  const [loadingPractitioners, setLoadingPractitioners] = useState(false);
  const [practitioner, setPractitioner] = useState<Practitioner | null>(null);
  const [day, setDay] = useState<Date>(days[0]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoadingFacilities(true);
    setError("");
    Promise.all([api.facilities(), getCurrentLocation()])
      .then(([list, coords]) => {
        if (!active) return;
        if (!coords) {
          setFacilities(list);
          return;
        }
        const withDistance = list.map((f) =>
          f.latitude != null && f.longitude != null
            ? {
                ...f,
                distanceKm: haversineKm(coords, {
                  lat: f.latitude,
                  lng: f.longitude,
                }),
              }
            : f,
        );
        withDistance.sort(
          (a, b) =>
            (a.distanceKm ?? Number.POSITIVE_INFINITY) -
            (b.distanceKm ?? Number.POSITIVE_INFINITY),
        );
        setFacilities(withDistance);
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
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!facility) return;
    let active = true;
    setLoadingPractitioners(true);
    setError("");
    api
      .practitioners(facility.id)
      .then((list) => {
        if (!active) return;
        setPractitioners(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar los profesionales.",
        );
      })
      .finally(() => {
        if (active) setLoadingPractitioners(false);
      });
    return () => {
      active = false;
    };
  }, [facility]);

  useEffect(() => {
    if (step !== "schedule" || !facility || !practitioner) return;
    let active = true;
    setLoadingSlots(true);
    setError("");
    api
      .slots(facility.id, practitioner.id, day)
      .then((list) => {
        if (!active) return;
        setSlots(list);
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
  }, [step, day, facility, practitioner]);

  const handleBack = () => {
    if (submitting) return;
    setError("");
    if (step === "facility") {
      onBack();
    } else if (step === "practitioner") {
      setPractitioner(null);
      setStep("facility");
    } else if (step === "schedule") {
      setSlot(null);
      setStep("practitioner");
    }
  };

  const currentStepNumber =
    step === "facility" ? 1 : step === "practitioner" ? 2 : 3;

  const confirm = async () => {
    if (!slot || !facility || !practitioner || submitting) return;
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
        practitionerId: practitioner.id,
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
          <strong>Especialista</strong>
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
          {loadingFacilities ? (
            <div className="loading-box" role="status" aria-live="polite">
              <Spinner />
              <span>Cargando establecimientos...</span>
            </div>
          ) : facilities.length === 0 ? (
            <p className="empty">
              No hay establecimientos públicos disponibles en este momento.
            </p>
          ) : (
            <div className="choice-list">
              {facilities.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="card choice-card"
                  onClick={() => {
                    setFacility(item);
                    setPractitioner(null);
                    setSlot(null);
                    setStep("practitioner");
                  }}
                >
                  <div className="choice-body">
                    <div className="facility-top">
                      <strong>{item.name}</strong>
                      {typeof item.distanceKm === "number" && (
                        <span className="badge badge--accent">
                          {item.distanceKm.toFixed(1).replace(".", ",")} km
                        </span>
                      )}
                    </div>
                    <span>{item.address}</span>
                  </div>
                  <span className="chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {step === "practitioner" && facility && (
        <section className="step-section">
          <div className="step-heading">
            <h2>Elija profesional o especialidad</h2>
            <p>
              Especialistas con agenda abierta en <strong>{facility.name}</strong>.
            </p>
          </div>
          {loadingPractitioners ? (
            <div className="loading-box" role="status" aria-live="polite">
              <Spinner />
              <span>Cargando profesionales...</span>
            </div>
          ) : practitioners.length === 0 ? (
            <p className="empty">
              Este establecimiento aún no tiene profesionales con agenda pública.
            </p>
          ) : (
            <div className="choice-list">
              {practitioners.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  className="card choice-card"
                  onClick={() => {
                    setPractitioner(doc);
                    setSlot(null);
                    setStep("schedule");
                  }}
                >
                  <div className="choice-body">
                    <strong>{doc.name}</strong>
                    <span>{doc.specialty}</span>
                  </div>
                  <span className="chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {step === "schedule" && facility && practitioner && (
        <section className="step-section">
          <div className="step-summary">
            <span className="badge badge--accent">{practitioner.specialty}</span>
            <span>
              {practitioner.name} · {facility.name}
            </span>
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
              <div className="loading-box" role="status" aria-live="polite">
                <Spinner />
                <span>Buscando horarios disponibles...</span>
              </div>
            ) : slots.length === 0 ? (
              <p className="empty">No hay cupos ese día.</p>
            ) : (
              <div className="slots">
                {slots.map((item) => {
                  const full = item.taken >= item.capacity;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={full || submitting}
                      onClick={() => {
                        setSlot(item);
                        if (error) setError("");
                      }}
                      className={`slot ${slot?.id === item.id ? "slot--on" : ""}`}
                    >
                      <strong>{time(item.startsAt)}</strong>
                      <small>
                        {full ? "Lleno" : `${item.capacity - item.taken} cupos`}
                      </small>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {slot && !loadingSlots && (
            <div className="card assigned-card">
              <span className="assigned-label">Resumen de la cita</span>
              <strong>{practitioner.name}</strong>
              <small>
                {practitioner.specialty} · {facility.name}
              </small>
            </div>
          )}

          <button
            className="btn btn--primary btn--floating"
            disabled={!slot || loadingSlots || submitting}
            onClick={() => void confirm()}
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
}: {
  appointment: Appointment;
  patient: Patient;
  onBack: () => void;
  onCancelled: () => void;
  onNotify: (notice: QueueNotice) => void;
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

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        cita: appointment.id,
        paciente: patient.name,
        centro: appointment.facilityId,
        especialidad: specialty,
        inicio: appointment.startsAt,
        turno: appointment.tokenNumber,
      }),
    [appointment, patient.name, specialty],
  );

  return (
    <main className="screen">
      <header className="topbar topbar--back">
        <button className="icon-btn" onClick={onBack} aria-label="Volver">
          <IconChevronLeft />
        </button>
        <h1>Mi cita</h1>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="detail-grid">
        {appointment.status === "booked" && (
          <section className="card qr-card" aria-label="Código QR de la cita">
            <span className="qr-label">Pase de cita · Código QR</span>
            <div className="qr-frame">
              <QRCodeSVG
                value={qrPayload}
                size={200}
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
              {appointment.tokenNumber ? ` · Turno ${appointment.tokenNumber}` : ""}
            </span>
          </section>
        )}

        <div className="detail-column">
          <section className="card detail-card">
            <p className="detail-date">{longDate(appointment.startsAt)}</p>
            <strong className="detail-time">{time(appointment.startsAt)}</strong>
            <div className="detail-rows">
              <div>
                <span>Profesional</span>
                <strong>{doctorName}</strong>
              </div>
              <div>
                <span>Especialidad</span>
                <strong>{specialty}</strong>
              </div>
              <div>
                <span>Establecimiento</span>
                <strong>{facilityName}</strong>
              </div>
              <div>
                <span>Dirección</span>
                <strong>{facilityAddress}</strong>
              </div>
            </div>
          </section>

          {appointment.status === "booked" && (
            <section
              className={`card attendance-card ${confirmed ? "attendance-card--ok" : ""}`}
            >
              <div className="attendance-copy">
                <strong>
                  {confirmed ? "Asistencia confirmada" : "Confirmar asistencia"}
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

          <button
            type="button"
            className="btn"
            onClick={onBack}
          >
            Volver a mis citas
          </button>

          {appointment.status === "booked" && (
            <>
              {confirming ? (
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
                  className="btn btn--ghost btn--floating"
                  onClick={() => setConfirming(true)}
                >
                  Cancelar cita
                </button>
              )}
            </>
          )}
        </div>
      </div>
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
              <span>Conectando con SPNS...</span>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!patient) {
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
      {screen === "book" ? (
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
        />
      ) : (
        <Home
          patient={patient}
          onBook={() => setScreen("book")}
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
