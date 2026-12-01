import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

import {
  api,
  isDemo,
  normalizeCedula,
  type Appointment,
  type Facility,
  type Patient,
  type Slot,
} from "./api";
import { useQueuePosition, type QueueNotice } from "./hooks/useQueuePosition";

type Screen = "login" | "home" | "book" | "detail";

const dayLabel = (date: Date) =>
  date.toLocaleDateString("es-VE", { weekday: "short", day: "numeric" });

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

function Login({ onLogin }: { onLogin: (patient: Patient) => void }) {
  const [letter, setLetter] = useState("V");
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = (event: React.FormEvent) => {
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
    window.setTimeout(() => {
      const patient = api.patientByCedula(`${letter}-${digits}`);
      setLoading(false);
      if (!patient) {
        setError(
          "No encontramos esa cédula. Puede tocar uno de los pacientes de prueba abajo.",
        );
        return;
      }
      onLogin(patient);
    }, 400);
  };

  const quickLogin = (patient: Patient) => {
    if (loading) return;
    setError("");
    setLoading(true);
    window.setTimeout(() => {
      setLoading(false);
      onLogin(patient);
    }, 300);
  };

  return (
    <main className="login-backdrop">
      <div className="login-shell">
        <form className="login-card" onSubmit={submit} noValidate>
          <header className="login-header">
            <img src="/logo.png" alt="Logo SPNS Táchira" className="login-logo" />
            <h1>Sus citas, en su teléfono</h1>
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
              <>
                <span>Continuar</span>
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
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </>
            )}
          </button>

          {isDemo && (
            <div className="demo">
              <p>Acceso rápido · Pacientes de prueba</p>
              {api.patients().map((patient) => (
                <button
                  key={patient.id}
                  type="button"
                  className="demo-patient"
                  disabled={loading}
                  onClick={() => quickLogin(patient)}
                >
                  <span>{patient.name}</span>
                  <small>{patient.cedula}</small>
                </button>
              ))}
            </div>
          )}
        </form>

        <p className="login-footer">MPPS · IVSS · Dirección de Salud Regional</p>
      </div>
    </main>
  );
}

function AppointmentCard({
  appointment,
  onClick,
}: {
  appointment: Appointment;
  onClick: () => void;
}) {
  const practitioner = api
    .practitioners()
    .find((p) => p.id === appointment.practitionerId);
  const facility = api
    .facilities()
    .find((f) => f.id === appointment.facilityId);
  const cancelled = appointment.status === "cancelled";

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
        <span className="appt-specialty">{practitioner?.specialty}</span>
        <strong>{practitioner?.name}</strong>
        <small>
          {time(appointment.startsAt)} · {facility?.name}
        </small>
      </div>
      <div className="appt-side">
        {appointment.status === "booked" && isToday(appointment.startsAt) ? (
          <span className="badge badge--accent">
            Turno {appointment.tokenNumber}
          </span>
        ) : cancelled ? (
          <span className="badge badge--muted">Cancelada</span>
        ) : appointment.attendanceConfirmed ? (
          <span className="badge">Asistencia confirmada</span>
        ) : (
          <span className="badge badge--warn">Por confirmar</span>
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
  const [refreshTick, setRefreshTick] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const appointments = useMemo(
    () => api.appointments(patient.id),
    [patient.id, refreshTick],
  );
  const token = useQueuePosition(patient.id, onNotify);
  const [demoStep, setDemoStep] = useState(0);
  const upcoming = appointments.filter(
    (a) => a.status === "booked" && new Date(a.startsAt) >= new Date(),
  );

  const pendingConfirmation = upcoming.find(
    (a) => !a.attendanceConfirmed && daysUntil(a.startsAt) <= 3,
  );

  const confirmAttendanceFromHome = (appointment: Appointment) => {
    if (confirmingId) return;
    setConfirmingId(appointment.id);
    window.setTimeout(() => {
      api.confirmAttendance(appointment.id);
      setConfirmingId(null);
      setRefreshTick((t) => t + 1);
      onNotify({
        title: "Asistencia confirmada",
        body: "Gracias. Su cupo quedó asegurado.",
      });
    }, 400);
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

      <div className="welcome-strip">
        <h1>Hola, {patient.name.split(" ")[0]}</h1>
        <p>Aquí puede ver sus citas, confirmar asistencia o agendar una nueva.</p>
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
            <strong>¿Asistirá a su cita de las {time(pendingConfirmation.startsAt)}?</strong>
            <p>
              Enviamos avisos 3 días y 1 día antes para confirmar su lugar.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            disabled={confirmingId === pendingConfirmation.id}
            onClick={() => confirmAttendanceFromHome(pendingConfirmation)}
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

      {isDemo && (
        <button
          type="button"
          className="btn btn--demo-notify"
          onClick={triggerDemoNotification}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          <span>Probar notificación (avisos y turno)</span>
        </button>
      )}

      <h2 className="section-title">Próximas citas</h2>

      {upcoming.length === 0 ? (
        <div className="empty">
          <p>No tiene citas pendientes. Toque el botón azul para agendar una.</p>
        </div>
      ) : (
        <div className="list">
          {upcoming.map((appointment) => (
            <AppointmentCard
              key={appointment.id}
              appointment={appointment}
              onClick={() => onOpen(appointment)}
            />
          ))}
        </div>
      )}

      {appointments.some((a) => a.status === "cancelled") && (
        <>
          <h2 className="section-title">Anteriores</h2>
          <div className="list">
            {appointments
              .filter((a) => a.status === "cancelled")
              .map((appointment) => (
                <AppointmentCard
                  key={appointment.id}
                  appointment={appointment}
                  onClick={() => onOpen(appointment)}
                />
              ))}
          </div>
        </>
      )}

      <button className="btn btn--primary btn--floating" onClick={onBook}>
        + Agendar cita
      </button>
    </main>
  );
}

type BookStep = "kind" | "specialty" | "facility" | "schedule";

function Book({
  patient,
  onDone,
  onBack,
  onNotify,
}: {
  patient: Patient;
  onDone: () => void;
  onBack: () => void;
  onNotify: (notice: QueueNotice) => void;
}) {
  const days = useMemo(() => {
    const result: Date[] = [];
    const cursor = new Date();
    while (result.length < 7) {
      cursor.setDate(cursor.getDate() + 1);
      if (cursor.getDay() !== 0 && cursor.getDay() !== 6) {
        result.push(new Date(cursor));
      }
    }
    return result;
  }, []);

  const specialties = useMemo(() => api.specialties(), []);
  const [step, setStep] = useState<BookStep>("kind");
  const [kind, setKind] = useState<"general" | "especializacion" | null>(null);
  const [service, setService] = useState<string>("");
  const [facility, setFacility] = useState<Facility | null>(null);
  const [day, setDay] = useState<Date>(days[0]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (step !== "schedule") return;
    setLoadingSlots(true);
    const timer = window.setTimeout(() => setLoadingSlots(false), 320);
    return () => window.clearTimeout(timer);
  }, [step, day, facility?.id]);

  const nearbyFacilities = useMemo(
    () => (service ? api.facilitiesForService(service) : []),
    [service],
  );

  const slots = useMemo(
    () =>
      facility && service
        ? api.slotsForService(facility.id, service, day)
        : [],
    [facility, service, day],
  );

  const assignedPractitioner = useMemo(() => {
    if (!slot?.practitionerId) return null;
    return (
      api.practitioners().find((p) => p.id === slot.practitionerId) ?? null
    );
  }, [slot]);

  const handleBack = () => {
    if (submitting) return;
    setError("");
    if (step === "kind") {
      onBack();
    } else if (step === "specialty") {
      setStep("kind");
    } else if (step === "facility") {
      setStep(kind === "especializacion" ? "specialty" : "kind");
    } else if (step === "schedule") {
      setSlot(null);
      setStep("facility");
    }
  };

  const totalSteps = kind === "especializacion" ? 4 : 3;
  const currentStepNumber =
    step === "kind"
      ? 1
      : step === "specialty"
        ? 2
        : step === "facility"
          ? kind === "especializacion"
            ? 3
            : 2
          : totalSteps;

  const confirm = () => {
    if (!slot || !facility || !assignedPractitioner || submitting) return;
    setError("");
    if (slot.taken >= slot.capacity) {
      setError("Ese cupo se llenó. Elija otro horario.");
      return;
    }
    if (api.hasConflict(patient.id, slot.startsAt)) {
      setError("Ya tiene una cita agendada para ese mismo día y hora.");
      return;
    }
    setSubmitting(true);
    window.setTimeout(() => {
      api.book({
        patientId: patient.id,
        practitionerId: assignedPractitioner.id,
        facilityId: facility.id,
        slot,
      });
      setSubmitting(false);
      onNotify({
        title: "Cita confirmada",
        body: `${time(slot.startsAt)} · Avisos programados 3 días y 1 día antes`,
      });
      onDone();
    }, 450);
  };

  return (
    <main className="screen">
      <header className="topbar topbar--back">
        <button className="icon-btn" onClick={handleBack} aria-label="Volver">
          <IconChevronLeft />
        </button>
        <div className="topbar-title">
          <h1>Agendar cita</h1>
          <span>
            Paso {currentStepNumber} de {totalSteps}
          </span>
        </div>
      </header>

      {step === "kind" && (
        <section className="step-section">
          <div className="step-heading">
            <h2>¿Qué desea agendar?</h2>
            <p>Seleccione el tipo de atención que necesita.</p>
          </div>
          <div className="choice-list">
            <button
              type="button"
              className="card choice-card"
              onClick={() => {
                setKind("general");
                setService("Medicina General");
                setFacility(null);
                setSlot(null);
                setStep("facility");
              }}
            >
              <div className="choice-body">
                <strong>Consulta general</strong>
                <span>Medicina General · atención primaria y evaluación</span>
              </div>
              <span className="chevron" aria-hidden="true">
                ›
              </span>
            </button>

            <button
              type="button"
              className="card choice-card"
              onClick={() => {
                setKind("especializacion");
                setService("");
                setFacility(null);
                setSlot(null);
                setStep("specialty");
              }}
            >
              <div className="choice-body">
                <strong>Especialización</strong>
                <span>Pediatría, Cardiología, Ginecología, Traumatología</span>
              </div>
              <span className="chevron" aria-hidden="true">
                ›
              </span>
            </button>
          </div>
        </section>
      )}

      {step === "specialty" && (
        <section className="step-section">
          <div className="step-heading">
            <h2>¿Qué tipo de servicio necesita?</h2>
            <p>Elija la especialidad médica para su consulta.</p>
          </div>
          <div className="choice-list">
            {specialties.map((item) => {
              const count = api.facilitiesForService(item).length;
              return (
                <button
                  key={item}
                  type="button"
                  className="card choice-card"
                  onClick={() => {
                    setService(item);
                    setFacility(null);
                    setSlot(null);
                    setStep("facility");
                  }}
                >
                  <div className="choice-body">
                    <strong>{item}</strong>
                    <span>
                      {count}{" "}
                      {count === 1
                        ? "establecimiento disponible"
                        : "establecimientos disponibles"}
                    </span>
                  </div>
                  <span className="chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {step === "facility" && (
        <section className="step-section">
          <div className="step-heading">
            <h2>Establecimientos más cercanos</h2>
            <p>
              Centros con disponibilidad en <strong>{service}</strong>,
              ordenados por cercanía.
            </p>
          </div>
          <div className="choice-list">
            {nearbyFacilities.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className="card choice-card"
                onClick={() => {
                  setFacility(item);
                  setSlot(null);
                  setStep("schedule");
                }}
              >
                <div className="choice-body">
                  <div className="facility-top">
                    <strong>{item.name}</strong>
                    <span className="badge badge--accent">
                      {item.distanceKm.toFixed(1).replace(".", ",")} km
                    </span>
                  </div>
                  <span>{item.address}</span>
                  {index === 0 && (
                    <small className="facility-nearest">Más cercano</small>
                  )}
                </div>
                <span className="chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === "schedule" && facility && (
        <section className="step-section">
          <div className="step-summary">
            <span className="badge badge--accent">{service}</span>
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

          {slot && assignedPractitioner && !loadingSlots && (
            <div className="card assigned-card">
              <span className="assigned-label">
                Profesional asignado automáticamente
              </span>
              <strong>{assignedPractitioner.name}</strong>
              <small>
                {assignedPractitioner.specialty} ·{" "}
                {assignedPractitioner.room ?? "Consultorio por asignar"}
              </small>
              <small className="assigned-reminder">
                Recibirá recordatorios 3 días y 1 día antes para confirmar asistencia.
              </small>
            </div>
          )}

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button
            className="btn btn--primary btn--floating"
            disabled={!slot || !assignedPractitioner || loadingSlots || submitting}
            onClick={confirm}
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
  const practitioner = api
    .practitioners()
    .find((p) => p.id === appointment.practitionerId);
  const facility = api
    .facilities()
    .find((f) => f.id === appointment.facilityId);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingAttendance, setConfirmingAttendance] = useState(false);
  const [confirmed, setConfirmed] = useState(
    Boolean(appointment.attendanceConfirmed),
  );

  const handleConfirmAttendance = () => {
    if (confirmingAttendance || confirmed) return;
    setConfirmingAttendance(true);
    window.setTimeout(() => {
      api.confirmAttendance(appointment.id);
      setConfirmingAttendance(false);
      setConfirmed(true);
      onNotify({
        title: "Asistencia confirmada",
        body: "Su lugar quedó asegurado para esta cita.",
      });
    }, 400);
  };

  const handleCancel = () => {
    if (cancelling) return;
    setCancelling(true);
    window.setTimeout(() => {
      api.cancel(appointment.id);
      setCancelling(false);
      onNotify({
        title: "Cita cancelada",
        body: "El cupo fue liberado correctamente.",
      });
      onCancelled();
    }, 400);
  };

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        cita: appointment.id,
        cedula: patient.cedula,
        paciente: patient.name,
        centro: facility?.id ?? appointment.facilityId,
        especialidad: practitioner?.specialty,
        inicio: appointment.startsAt,
        turno: appointment.tokenNumber,
      }),
    [appointment, patient, facility, practitioner],
  );

  return (
    <main className="screen">
      <header className="topbar topbar--back">
        <button className="icon-btn" onClick={onBack} aria-label="Volver">
          <IconChevronLeft />
        </button>
        <h1>Mi cita</h1>
      </header>

      {appointment.status === "booked" && (
        <section className="card qr-card" aria-label="Código QR de la cita">
          <span className="qr-label">Pase de cita · Código QR</span>
          <div className="qr-frame">
            <QRCodeSVG
              value={qrPayload}
              size={180}
              level="M"
              bgColor="#ffffff"
              fgColor="#03254c"
            />
          </div>
          <p className="qr-hint">
            Muestre este código al llegar al centro de salud.
          </p>
          <span className="qr-code-id">
            Código: {appointment.id.toUpperCase()}
            {appointment.tokenNumber ? ` · Turno ${appointment.tokenNumber}` : ""}
          </span>
        </section>
      )}

      <section className="card detail-card">
        <p className="detail-date">{longDate(appointment.startsAt)}</p>
        <strong className="detail-time">{time(appointment.startsAt)}</strong>
        <div className="detail-rows">
          <div>
            <span>Profesional</span>
            <strong>{practitioner?.name}</strong>
          </div>
          <div>
            <span>Especialidad</span>
            <strong>{practitioner?.specialty}</strong>
          </div>
          <div>
            <span>Establecimiento</span>
            <strong>{facility?.name}</strong>
          </div>
          <div>
            <span>Dirección</span>
            <strong>{facility?.address}</strong>
          </div>
          <div>
            <span>Consultorio</span>
            <strong>{practitioner?.room ?? "Por asignar"}</strong>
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
                : "Enviamos avisos 3 días y 1 día antes. También puede confirmar ahora."}
            </p>
          </div>
          {!confirmed && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={confirmingAttendance}
              onClick={handleConfirmAttendance}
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
                  onClick={handleCancel}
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
    </main>
  );
}

export default function App() {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [screen, setScreen] = useState<Screen>("login");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [toast, setToast] = useState<QueueNotice | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((notice: QueueNotice) => {
    setToast(notice);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.screen = screen;
  }, [screen]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  if (!patient) {
    return (
      <Login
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
          onDone={() => setScreen("home")}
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
