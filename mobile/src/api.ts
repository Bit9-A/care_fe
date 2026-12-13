import { API_BASE, API_ROOT, IS_DEMO, IS_KIOSK } from "./config";
import { demo, normalizeCedula } from "./mock/db";

export interface Patient {
  id: string;
  cedula: string;
  name: string;
  birthDate: string;
  sex: "F" | "M";
  phone: string;
}

export interface Practitioner {
  id: string;
  name: string;
  specialty: string;
  facilityId: string;
  room?: string;
}

export interface SpecialtyGroup {
  name: string;
  practitioners: { id: string; name: string }[];
}

export interface Facility {
  id: string;
  name: string;
  address: string;
  phone: string;
  distanceKm?: number;
  latitude?: number;
  longitude?: number;
}

export interface Slot {
  id: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  taken: number;
  practitionerId?: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  practitionerId: string;
  practitionerName?: string;
  practitionerSpecialty?: string;
  facilityId: string;
  facilityName?: string;
  facilityAddress?: string;
  slotId: string;
  startsAt: string;
  endsAt: string;
  status: "booked" | "cancelled" | "fulfilled";
  tokenNumber: number | null;
  tokenCode?: string | null;
  attendanceConfirmed?: boolean;
  attendanceConfirmedAt?: string;
}

export interface Token {
  number: number;
  code: string;
  specialty?: string;
  appointmentId?: string;
  facilityId?: string;
  facilityName?: string;
  practitionerName?: string;
  startsAt?: string;
  status: "waiting" | "called";
  ahead: number;
}

export interface RegisterPatientInput {
  name: string;
  gender: "male" | "female";
  dateOfBirth: string;
  address: string;
}

export interface EmailOtpVerifyResult {
  patients: Patient[];
  hasPassword: boolean;
}

export interface KioskQrResult {
  patient: Patient;
  appointment: Appointment | null;
}

export interface KioskConfirmResult {
  appointmentId: string;
  tokenId: string;
  queueId: string;
  tokenNumber: number;
  tokenCode: string;
  delivery: "print" | "digital";
  emailSent: boolean;
}

export interface RegisterAccountInput extends RegisterPatientInput {
  email: string;
  phoneNumber: string;
  cedula: string;
  password: string;
  pin: string;
}

export interface ApiClient {
  sendEmailOtp: (email: string, phone?: string) => Promise<{ hasPassword: boolean }>;
  verifyEmailOtp: (
    email: string,
    otp: string,
    phone?: string,
  ) => Promise<EmailOtpVerifyResult>;
  setPassword: (password: string) => Promise<void>;
  setPin: (cedula: string, pin: string) => Promise<void>;
  kioskLogin: (cedula: string, pin: string) => Promise<Patient[]>;
  kioskQrLogin: (qrData: string) => Promise<KioskQrResult>;
  kioskConfirm: (
    appointmentId: string,
    delivery: "print" | "digital",
  ) => Promise<KioskConfirmResult>;
  loginWithPassword: (identifier: string, password: string) => Promise<Patient[]>;
  registerAccount: (input: RegisterAccountInput) => Promise<Patient>;
  sendOtp: (phone: string) => Promise<void>;
  verifyOtp: (phone: string, otp: string) => Promise<Patient[]>;
  registerPatient: (input: RegisterPatientInput) => Promise<Patient>;
  restoreSession: () => Promise<Patient | null>;
  selectPatient: (patientId: string) => void;
  logout: () => void;
  patients: () => Promise<Patient[]>;
  patientByCedula: (cedula: string) => Promise<Patient | null>;
  specialties: () => Promise<string[]>;
  facilities: () => Promise<Facility[]>;
  facilitiesPage: (params?: {
    page?: number;
    limit?: number;
    name?: string;
    organization?: string;
  }) => Promise<{ results: Facility[]; count: number; hasMore: boolean }>;
  municipalities: () => Promise<{ id: string; name: string }[]>;
  agendaFacilityIds: () => Promise<string[]>;
  facilitiesForService: (specialty: string) => Promise<Facility[]>;
  practitioners: (facilityId?: string) => Promise<Practitioner[]>;
  facilitySpecialties: (facilityId: string) => Promise<SpecialtyGroup[]>;
  slots: (
    facilityId: string,
    practitionerId: string,
    day: Date,
  ) => Promise<Slot[]>;
  slotsForService: (
    facilityId: string,
    specialty: string,
    day: Date,
  ) => Promise<Slot[]>;
  appointments: (patientId: string) => Promise<Appointment[]>;
  hasConflict: (patientId: string, startsAt: string) => Promise<boolean>;
  book: (input: {
    patientId: string;
    practitionerId: string;
    facilityId: string;
    slot: Slot;
  }) => Promise<Appointment>;
  cancel: (patientId: string, appointmentId: string) => Promise<void>;
  confirmAttendance: (appointmentId: string) => Promise<void>;
  token: (patientId: string) => Promise<Token | null>;
}

const TOKEN_STORAGE_KEY = "spns_patient_token";
const PATIENT_STORAGE_KEY = "spns_patient_id";
const CONFIRMED_STORAGE_KEY = "spns_confirmed_appointments";

let memoryToken: string | null = null;
let memoryPatientId: string | null = null;

function getToken(): string | null {
  return IS_KIOSK ? memoryToken : localStorage.getItem(TOKEN_STORAGE_KEY);
}

function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1] ?? ""));
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function setToken(token: string) {
  if (IS_KIOSK) {
    memoryToken = token;
  } else {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

function getSavedPatientId(): string | null {
  return IS_KIOSK ? memoryPatientId : localStorage.getItem(PATIENT_STORAGE_KEY);
}

function setSavedPatientId(patientId: string) {
  if (IS_KIOSK) {
    memoryPatientId = patientId;
  } else {
    localStorage.setItem(PATIENT_STORAGE_KEY, patientId);
  }
}

function clearSession() {
  memoryToken = null;
  memoryPatientId = null;
  if (!IS_KIOSK) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(PATIENT_STORAGE_KEY);
  }
}

export function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[\s()-]/g, "");
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("00")) return `+${cleaned.slice(2)}`;
  if (cleaned.startsWith("0") && cleaned.length >= 10) {
    return `+58${cleaned.slice(1)}`;
  }
  if (/^\d{10}$/.test(cleaned)) {
    return `+58${cleaned}`;
  }
  return `+${cleaned}`;
}

function formatDateYMD(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getConfirmedMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CONFIRMED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function cleanUserMessage(raw: string): string | null {
  const text = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  // Descarta volcados técnicos (HTML de Django, trazas, SQL) que no debe ver
  // un paciente frente al tótem.
  if (
    /page not found|using the urlconf|request method|traceback|exception|django|sql|debug|status code|not found/i.test(
      text,
    )
  ) {
    return null;
  }
  if (/error de servidor|error \d{3}/i.test(text)) return null;
  return text.length > 160 ? null : text;
}

function friendlyByStatus(status: number): string {
  if (status === 400) return "Los datos ingresados no son válidos. Revíselos e intente de nuevo.";
  if (status === 401) return "Su sesión expiró. Vuelva a iniciar sesión.";
  if (status === 403) return "No tiene permiso para esta acción.";
  if (status === 404) return "No encontramos la información solicitada. Consulte en recepción.";
  if (status === 409) return "Esa acción ya fue realizada.";
  if (status === 429) return "Demasiados intentos seguidos. Espere un momento e intente de nuevo.";
  if (status >= 500) return "El sistema no está disponible en este momento. Intente de nuevo en unos minutos.";
  return "No pudimos completar la solicitud. Intente de nuevo.";
}

function extractErrorMessage(payload: unknown, status: number): string {
  const fallback = friendlyByStatus(status);
  if (!payload || typeof payload !== "object") return fallback;

  const data = payload as Record<string, unknown>;
  const candidates: unknown[] = [
    data.detail,
    data.message,
    data.error,
    Array.isArray(data.errors) ? (data.errors[0] as Record<string, unknown>)?.msg : null,
    Array.isArray(data.errors) ? (data.errors[0] as Record<string, unknown>)?.detail : null,
    ...Object.values(data),
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const cleaned = cleanUserMessage(candidate);
      if (cleaned) return cleaned;
      continue;
    }
    if (Array.isArray(candidate) && typeof candidate[0] === "string") {
      const cleaned = cleanUserMessage(candidate[0]);
      if (cleaned) return cleaned;
    }
  }

  return fallback;
}

async function httpRequest<T>(
  path: string,
  init: RequestInit = {},
  auth = true,
  baseUrl = API_BASE,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (auth) {
    const token = getToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new Error(
      "No pudimos conectar con el servidor. Revise su conexión a internet e intente de nuevo.",
    );
  }

  if (response.status === 401 && auth) {
    clearSession();
  }

  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    throw new Error(extractErrorMessage(json, response.status));
  }

  return json as T;
}

function mapPatient(raw: Record<string, unknown>): Patient {
  const gender = String(raw.gender ?? "").toLowerCase();
  return {
    id: String(raw.id ?? ""),
    cedula: String(raw.phone_number ?? raw.id ?? ""),
    name: String(raw.name ?? "Paciente"),
    birthDate: String(raw.date_of_birth ?? ""),
    sex: gender === "female" ? "F" : "M",
    phone: String(raw.phone_number ?? ""),
  };
}

function mapFacility(raw: Record<string, unknown>): Facility {
  const district = raw.district as Record<string, unknown> | undefined;
  const state = raw.state as Record<string, unknown> | undefined;
  const addressParts = [
    raw.address ? String(raw.address) : "",
    district?.name ? String(district.name) : "",
    state?.name ? String(state.name) : "",
  ].filter(Boolean);
  const lat = Number(raw.latitude);
  const lng = Number(raw.longitude);
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? "Centro de salud"),
    address: addressParts.join(", ") || "Dirección disponible en recepción",
    phone: String(raw.phone_number ?? ""),
    latitude: Number.isFinite(lat) && lat !== 0 ? lat : undefined,
    longitude: Number.isFinite(lng) && lng !== 0 ? lng : undefined,
  };
}

function mapPractitioner(
  raw: Record<string, unknown>,
  facilityId: string,
): Practitioner {
  const fullName = [raw.prefix, raw.first_name, raw.last_name, raw.suffix]
    .filter((part) => typeof part === "string" && part.trim())
    .join(" ")
    .trim();
  const specialty =
    (typeof raw.qualification === "string" && raw.qualification.trim()) ||
    (typeof raw.user_type === "string" && raw.user_type.trim() === "doctor"
      ? "Medicina General"
      : String(raw.user_type ?? "Consulta médica"));
  return {
    id: String(raw.id ?? ""),
    name: fullName || String(raw.username ?? "Profesional"),
    specialty,
    facilityId,
  };
}

function mapAppointment(raw: Record<string, unknown>): Appointment {
  const slot = (raw.token_slot ?? {}) as Record<string, unknown>;
  const facility = (raw.facility ?? {}) as Record<string, unknown>;
  const resource = (raw.resource ?? {}) as Record<string, unknown>;
  const token = (raw.token ?? null) as Record<string, unknown> | null;
  const patient = (raw.patient ?? {}) as Record<string, unknown>;
  const confirmedMap = getConfirmedMap();
  const id = String(raw.id ?? "");

  const practitionerName = [
    resource.prefix,
    resource.first_name,
    resource.last_name,
    resource.suffix,
  ]
    .filter((part) => typeof part === "string" && part.trim())
    .join(" ")
    .trim();

  const rawStatus = String(raw.status ?? "booked").toLowerCase();
  const isCheckedInOnServer =
    rawStatus === "checked_in" ||
    rawStatus === "arrived" ||
    rawStatus === "in_consultation";
  const status: Appointment["status"] =
    rawStatus === "cancelled" || rawStatus === "entered_in_error"
      ? "cancelled"
      : rawStatus === "fulfilled"
        ? "fulfilled"
        : "booked";

  const tokenNum =
    typeof token?.number === "number"
      ? token.number
      : token?.number != null && !Number.isNaN(Number(token.number))
        ? Number(token.number)
        : null;
  const tokenCategory = (token?.category ?? null) as Record<
    string,
    unknown
  > | null;
  const tokenShorthand =
    typeof tokenCategory?.shorthand === "string"
      ? tokenCategory.shorthand.trim()
      : "";
  const tokenCode =
    tokenNum != null
      ? `${tokenShorthand || "TUR"}-${String(tokenNum).padStart(3, "0")}`
      : null;

  return {
    id,
    patientId: String(patient.id ?? ""),
    practitionerId: String(resource.id ?? ""),
    practitionerName:
      practitionerName || String(resource.username ?? "Profesional asignado"),
    practitionerSpecialty:
      (typeof resource.qualification === "string" && resource.qualification) ||
      (typeof tokenCategory?.name === "string" && tokenCategory.name) ||
      "Consulta médica",
    facilityId: String(facility.id ?? ""),
    facilityName: String(facility.name ?? "Establecimiento"),
    facilityAddress: facility.address ? String(facility.address) : undefined,
    slotId: String(slot.id ?? ""),
    startsAt: String(slot.start_datetime ?? new Date().toISOString()),
    endsAt: String(slot.end_datetime ?? new Date().toISOString()),
    status,
    tokenNumber: tokenNum,
    tokenCode,
    attendanceConfirmed: isCheckedInOnServer || Boolean(confirmedMap[id]),
    attendanceConfirmedAt:
      confirmedMap[id] ??
      (isCheckedInOnServer && raw.modified_date
        ? String(raw.modified_date)
        : undefined),
  };
}

const httpApi: ApiClient = {
  async sendEmailOtp(email: string, phone?: string) {
    const body: Record<string, string> = { email: email.trim().toLowerCase() };
    if (phone?.trim()) {
      body.phone_number = normalizePhone(phone);
    }
    const res = await httpRequest<{ has_password?: boolean }>(
      "/api/patient_auth/send-email-otp/",
      { method: "POST", body: JSON.stringify(body) },
      false,
      API_ROOT,
    );
    return { hasPassword: Boolean(res.has_password) };
  },

  async verifyEmailOtp(email: string, otp: string, phone?: string) {
    const body: Record<string, string> = {
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
    };
    if (phone?.trim()) {
      body.phone_number = normalizePhone(phone);
    }
    const res = await httpRequest<{ access: string; has_password?: boolean }>(
      "/api/patient_auth/verify-email-otp/",
      { method: "POST", body: JSON.stringify(body) },
      false,
      API_ROOT,
    );
    setToken(res.access);
    const patientsRes = await httpRequest<{
      results?: Record<string, unknown>[];
    }>("/otp/patient/");
    return {
      patients: (patientsRes.results ?? []).map(mapPatient),
      hasPassword: Boolean(res.has_password),
    };
  },

  async setPassword(password: string) {
    await httpRequest(
      "/api/patient_auth/set-password/",
      { method: "POST", body: JSON.stringify({ password }) },
      true,
      API_ROOT,
    );
  },

  async setPin(cedula: string, pin: string) {
    await httpRequest(
      "/api/patient_auth/set-pin/",
      { method: "POST", body: JSON.stringify({ cedula, pin }) },
      true,
      API_ROOT,
    );
  },

  async kioskLogin(cedula: string, pin: string) {
    const res = await httpRequest<{ access: string }>(
      "/api/patient_auth/kiosk-login/",
      { method: "POST", body: JSON.stringify({ cedula, pin }) },
      false,
      API_ROOT,
    );
    setToken(res.access);
    const patientsRes = await httpRequest<{
      results?: Record<string, unknown>[];
    }>("/otp/patient/");
    return (patientsRes.results ?? []).map(mapPatient);
  },

  async kioskQrLogin(qrData: string) {
    const res = await httpRequest<{
      access: string;
      appointment_id: string;
      patient_id: string;
    }>(
      "/api/patient_auth/kiosk-qr/",
      { method: "POST", body: JSON.stringify({ qr_data: qrData }) },
      false,
      API_ROOT,
    );
    setToken(res.access);
    const [patientsRes, apptsRes] = await Promise.all([
      httpRequest<{ results?: Record<string, unknown>[] }>("/otp/patient/"),
      httpRequest<{ results?: Record<string, unknown>[] }>(
        "/otp/slots/get_appointments/",
      ),
    ]);
    const patients = (patientsRes.results ?? []).map(mapPatient);
    const patient =
      patients.find((p) => p.id === res.patient_id) ?? patients[0];
    if (!patient) {
      throw new Error("No se encontró el perfil del paciente de esa cita.");
    }
    setSavedPatientId(patient.id);
    const appointments = (apptsRes.results ?? []).map(mapAppointment);
    const appointment =
      appointments.find((a) => a.id === res.appointment_id) ?? null;
    return { patient, appointment };
  },

  async kioskConfirm(appointmentId: string, delivery: "print" | "digital") {
    const res = await httpRequest<{
      appointment_id: string;
      token_id?: string;
      queue_id?: string;
      token_number: number;
      token_code: string;
      delivery: "print" | "digital";
      email_sent: boolean;
    }>(
      "/api/patient_auth/kiosk-confirm/",
      {
        method: "POST",
        body: JSON.stringify({ appointment_id: appointmentId, delivery }),
      },
      true,
      API_ROOT,
    );
    return {
      appointmentId: res.appointment_id,
      tokenId: res.token_id ?? "",
      queueId: res.queue_id ?? "",
      tokenNumber: res.token_number,
      tokenCode: res.token_code,
      delivery: res.delivery,
      emailSent: res.email_sent,
    };
  },

  async loginWithPassword(identifier: string, password: string) {
    const res = await httpRequest<{ access: string }>(
      "/api/patient_auth/login/",
      {
        method: "POST",
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      },
      false,
      API_ROOT,
    );
    setToken(res.access);
    const patientsRes = await httpRequest<{
      results?: Record<string, unknown>[];
    }>("/otp/patient/");
    return (patientsRes.results ?? []).map(mapPatient);
  },

  async registerAccount(input: RegisterAccountInput) {
    const res = await httpRequest<{ access: string }>(
      "/api/patient_auth/register-account/",
      {
        method: "POST",
        body: JSON.stringify({
          email: input.email.trim().toLowerCase(),
          phone_number: normalizePhone(input.phoneNumber),
          cedula: input.cedula.trim(),
          password: input.password,
          pin: input.pin.trim(),
        }),
      },
      false,
      API_ROOT,
    );
    setToken(res.access);
    return this.registerPatient({
      name: input.name,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      address: input.address,
    });
  },

  async sendOtp(phone: string) {
    const normalized = normalizePhone(phone);
    await httpRequest("/otp/send/", {
      method: "POST",
      body: JSON.stringify({ phone_number: normalized }),
    }, false);
  },

  async verifyOtp(phone: string, otp: string) {
    const normalized = normalizePhone(phone);
    const loginRes = await httpRequest<{ access: string }>(
      "/otp/login/",
      {
        method: "POST",
        body: JSON.stringify({ phone_number: normalized, otp: otp.trim() }),
      },
      false,
    );
    localStorage.setItem(TOKEN_STORAGE_KEY, loginRes.access);
    const patientsRes = await httpRequest<{
      results?: Record<string, unknown>[];
    }>("/otp/patient/");
    return (patientsRes.results ?? []).map(mapPatient);
  },

  async registerPatient(input: RegisterPatientInput) {
    const orgsRes = await httpRequest<{
      results?: { id: string; name?: string }[];
    }>("/govt/organization/?org_type=govt&limit=10", {}, false);
    const tachira = orgsRes.results?.find((o) =>
      (o.name ?? "").toLowerCase().includes("táchira") ||
      (o.name ?? "").toLowerCase().includes("tachira"),
    );
    const orgId = tachira?.id ?? orgsRes.results?.[0]?.id;
    if (!orgId) {
      throw new Error(
        "No hay organizaciones geográficas configuradas en el servidor.",
      );
    }
    const created = await httpRequest<Record<string, unknown>>("/otp/patient/", {
      method: "POST",
      body: JSON.stringify({
        name: input.name.trim(),
        gender: input.gender,
        date_of_birth: input.dateOfBirth,
        address: input.address.trim() || "Táchira, Venezuela",
        pincode: 5001,
        geo_organization: orgId,
      }),
    });
    const patient = mapPatient(created);
    setSavedPatientId(patient.id);
    return patient;
  },

  async restoreSession() {
    if (IS_KIOSK) return null;
    const token = getToken();
    if (!token) return null;
    if (isTokenExpired(token)) {
      clearSession();
      return null;
    }
    try {
      const patientsRes = await httpRequest<{
        results?: Record<string, unknown>[];
      }>("/otp/patient/");
      const list = (patientsRes.results ?? []).map(mapPatient);
      if (list.length === 0) return null;
      const savedId = getSavedPatientId();
      return list.find((p) => p.id === savedId) ?? list[0];
    } catch {
      return null;
    }
  },

  selectPatient(patientId: string) {
    setSavedPatientId(patientId);
  },

  logout() {
    clearSession();
  },

  async patients() {
    const res = await httpRequest<{ results?: Record<string, unknown>[] }>(
      "/otp/patient/",
    );
    return (res.results ?? []).map(mapPatient);
  },

  async patientByCedula() {
    return null;
  },

  async specialties() {
    return [];
  },

  async facilities() {
    const CACHE_KEY = "sigmed_mobile_facilities_cache_v1";
    const CACHE_TTL_MS = 10 * 60_000;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts: number; data: Facility[] };
        if (
          parsed?.data?.length &&
          Date.now() - parsed.ts < CACHE_TTL_MS
        ) {
          return parsed.data;
        }
      }
    } catch {
      // Ignorar caché corrupta
    }

    const pageSize = 100;
    const firstRes: {
      count?: number;
      results?: Record<string, unknown>[];
    } = await httpRequest(
      `/getallfacilities/?limit=${pageSize}&offset=0`,
      {},
      false,
    );

    const collected: Record<string, unknown>[] = [...(firstRes.results ?? [])];
    const total =
      typeof firstRes.count === "number"
        ? Math.min(firstRes.count, 2000)
        : collected.length;

    const offsets: number[] = [];
    for (let off = pageSize; off < total; off += pageSize) {
      offsets.push(off);
    }

    if (offsets.length > 0) {
      const restPages = await Promise.all(
        offsets.map((off) =>
          httpRequest<{ results?: Record<string, unknown>[] }>(
            `/getallfacilities/?limit=${pageSize}&offset=${off}`,
            {},
            false,
          ),
        ),
      );
      for (const page of restPages) {
        if (page.results?.length) {
          collected.push(...page.results);
        }
      }
    }

    const mapped = collected.map(mapFacility);
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ ts: Date.now(), data: mapped }),
      );
    } catch {
      // Ignorar si excede cuota de almacenamiento
    }
    return mapped;
  },

  async facilitiesPage(params?: {
    page?: number;
    limit?: number;
    name?: string;
    organization?: string;
  }) {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.max(1, Math.min(100, params?.limit ?? 24));
    const offset = (page - 1) * limit;
    const qs = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    const query = params?.name?.trim();
    if (query) {
      qs.set("name", query);
    }
    if (params?.organization) {
      qs.set("organization", params.organization);
    }

    const res: {
      count?: number;
      results?: Record<string, unknown>[];
      next?: string | null;
    } = await httpRequest(`/getallfacilities/?${qs.toString()}`, {}, false);

    const results = (res.results ?? []).map(mapFacility);
    const count = typeof res.count === "number" ? res.count : results.length;
    const hasMore = Boolean(res.next) || offset + results.length < count;
    return { results, count, hasMore };
  },

  async municipalities() {
    const CACHE_KEY = "sigmed_mobile_municipalities_v1";
    const CACHE_TTL_MS = 30 * 60_000;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          ts: number;
          data: { id: string; name: string }[];
        };
        if (parsed?.data?.length && Date.now() - parsed.ts < CACHE_TTL_MS) {
          return parsed.data;
        }
      }
    } catch {
      // Ignorar caché corrupta
    }

    const res: {
      results?: { id?: string; name?: string; description?: string }[];
    } = await httpRequest(
      "/govt/organization/?org_type=govt&level_cache=2&limit=50",
      {},
      false,
    );
    const list = (res.results ?? [])
      .filter((o) => o.id && (o.description || o.name))
      .map((o) => ({
        id: String(o.id),
        name: String(o.description || o.name)
          .replace(/^Municipio\s+/i, "")
          .trim(),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));

    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ ts: Date.now(), data: list }),
      );
    } catch {
      // Ignorar
    }
    return list;
  },

  async agendaFacilityIds() {
    const CACHE_KEY = "sigmed_mobile_agenda_ids_v1";
    const CACHE_TTL_MS = 5 * 60_000;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts: number; data: string[] };
        if (parsed?.data && Date.now() - parsed.ts < CACHE_TTL_MS) {
          return parsed.data;
        }
      }
    } catch {
      // Ignorar caché corrupta
    }

    const res: { results?: string[] } = await httpRequest(
      "/api/patient_auth/agenda-facilities/",
      {},
      false,
      API_ROOT,
    );
    const ids = (res.results ?? []).map(String);
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ ts: Date.now(), data: ids }),
      );
    } catch {
      // Ignorar
    }
    return ids;
  },

  async facilitiesForService() {
    return httpApi.facilities();
  },

  async practitioners(facilityId?: string) {
    if (!facilityId) return [];
    const res = await httpRequest<{ results?: Record<string, unknown>[] }>(
      `/facility/${facilityId}/schedulable_users/?limit=100`,
      {},
      false,
    );
    return (res.results ?? []).map((u) => mapPractitioner(u, facilityId));
  },

  async facilitySpecialties(facilityId: string) {
    const res: {
      results?: {
        name?: string;
        practitioners?: { id?: string; name?: string }[];
      }[];
    } = await httpRequest(
      `/api/patient_auth/facility/${facilityId}/specialties/`,
      {},
      false,
      API_ROOT,
    );
    return (res.results ?? []).map((group) => ({
      name: String(group.name ?? "Consulta médica"),
      practitioners: (group.practitioners ?? []).map((doc) => ({
        id: String(doc.id ?? ""),
        name: String(doc.name ?? "Profesional"),
      })),
    }));
  },

  async slots(facilityId: string, practitionerId: string, day: Date) {
    const res = await httpRequest<{ results?: Record<string, unknown>[] }>(
      "/otp/slots/get_slots_for_day/",
      {
        method: "POST",
        body: JSON.stringify({
          facility: facilityId,
          resource_type: "practitioner",
          resource_id: practitionerId,
          day: formatDateYMD(day),
        }),
      },
    );
    return (res.results ?? []).map((raw) => {
      const availability = (raw.availability ?? {}) as Record<string, unknown>;
      return {
        id: String(raw.id ?? ""),
        startsAt: String(raw.start_datetime ?? ""),
        endsAt: String(raw.end_datetime ?? ""),
        capacity: Number(availability.tokens_per_slot ?? 1),
        taken: Number(raw.allocated ?? 0),
        practitionerId,
      };
    });
  },

  async slotsForService(facilityId: string, _specialty: string, day: Date) {
    const docs = await httpApi.practitioners(facilityId);
    if (docs.length === 0) return [];
    return httpApi.slots(facilityId, docs[0].id, day);
  },

  async appointments(patientId: string) {
    const res = await httpRequest<{ results?: Record<string, unknown>[] }>(
      "/otp/slots/get_appointments/",
    );
    return (res.results ?? [])
      .map(mapAppointment)
      .filter((a) => !patientId || a.patientId === patientId)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },

  async hasConflict(patientId: string, startsAt: string) {
    const list = await httpApi.appointments(patientId);
    return list.some(
      (a) => a.status === "booked" && a.startsAt === startsAt,
    );
  },

  async book(input) {
    const created = await httpRequest<Record<string, unknown>>(
      `/otp/slots/${input.slot.id}/create_appointment/`,
      {
        method: "POST",
        body: JSON.stringify({
          patient: input.patientId,
          note: "",
        }),
      },
    );
    return mapAppointment(created);
  },

  async cancel(patientId: string, appointmentId: string) {
    await httpRequest("/otp/slots/cancel_appointment/", {
      method: "POST",
      body: JSON.stringify({
        patient: patientId,
        appointment: appointmentId,
      }),
    });
  },

  async confirmAttendance(appointmentId: string) {
    await httpRequest(
      "/api/patient_auth/confirm-attendance/",
      {
        method: "POST",
        body: JSON.stringify({ appointment_id: appointmentId }),
      },
      true,
      API_ROOT,
    );
    const map = getConfirmedMap();
    map[appointmentId] = new Date().toISOString();
    localStorage.setItem(CONFIRMED_STORAGE_KEY, JSON.stringify(map));
  },

  async token(patientId: string) {
    const list = await httpApi.appointments(patientId);
    const today = new Date();
    const todayAppt = list.find((a) => {
      if (a.status !== "booked" || a.tokenNumber == null) return false;
      const d = new Date(a.startsAt);
      return (
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear()
      );
    });
    if (!todayAppt?.tokenNumber) return null;
    return {
      number: todayAppt.tokenNumber,
      code:
        todayAppt.tokenCode ??
        `TUR-${String(todayAppt.tokenNumber).padStart(3, "0")}`,
      specialty: todayAppt.practitionerSpecialty,
      appointmentId: todayAppt.id,
      facilityId: todayAppt.facilityId,
      facilityName: todayAppt.facilityName,
      practitionerName: todayAppt.practitionerName,
      startsAt: todayAppt.startsAt,
      status: "waiting",
      ahead: 0,
    };
  },
};

const demoApi: ApiClient = {
  async sendEmailOtp() {
    return { hasPassword: false };
  },
  async verifyEmailOtp() {
    return { patients: demo.patients(), hasPassword: false };
  },
  async setPassword() {},
  async setPin() {},
  async kioskLogin() {
    return demo.patients();
  },
  async kioskQrLogin() {
    const p = demo.patients()[0];
    const appts = demo.appointments(p.id);
    return { patient: p, appointment: appts[0] ?? null };
  },
  async kioskConfirm(appointmentId: string, delivery: "print" | "digital") {
    return {
      appointmentId,
      tokenId: `demo-token-${appointmentId}`,
      queueId: "demo-queue-1",
      tokenNumber: 1,
      tokenCode: "TUR-001",
      delivery,
      emailSent: delivery === "digital",
    };
  },
  async loginWithPassword() {
    return demo.patients();
  },
  async registerAccount(input) {
    return this.registerPatient(input);
  },
  async sendOtp() {},
  async verifyOtp() {
    return demo.patients();
  },
  async registerPatient(input) {
    return {
      id: `p-${Date.now()}`,
      cedula: "V-00000000",
      name: input.name,
      birthDate: input.dateOfBirth,
      sex: input.gender === "female" ? "F" : "M",
      phone: "+584140000000",
    };
  },
  async restoreSession() {
    return null;
  },
  selectPatient() {},
  logout() {},
  async patients() {
    return demo.patients();
  },
  async patientByCedula(cedula: string) {
    return demo.patientByCedula(cedula);
  },
  async specialties() {
    return demo.specialties();
  },
  async facilities() {
    return demo.facilities();
  },
  async facilitiesPage(params) {
    const all = demo.facilities();
    const q = (params?.name ?? "").trim().toLowerCase();
    const filtered = q
      ? all.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            f.address.toLowerCase().includes(q),
        )
      : all;
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.max(1, params?.limit ?? 24);
    const start = (page - 1) * limit;
    const results = filtered.slice(start, start + limit);
    return {
      results,
      count: filtered.length,
      hasMore: start + results.length < filtered.length,
    };
  },
  async municipalities() {
    return [
      { id: "demo-sc", name: "San Cristóbal" },
      { id: "demo-cardenas", name: "Cárdenas" },
    ];
  },
  async agendaFacilityIds() {
    return demo.facilities().map((item) => item.id);
  },
  async facilitySpecialties(facilityId: string) {
    const docs = demo
      .practitioners()
      .filter((doc) => !facilityId || doc.facilityId === facilityId);
    const grouped = new Map<string, { id: string; name: string }[]>();
    for (const doc of docs) {
      const key = doc.specialty || "Consulta médica";
      grouped.set(key, [
        ...(grouped.get(key) ?? []),
        { id: doc.id, name: doc.name },
      ]);
    }
    return [...grouped.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], "es"))
      .map(([name, practitioners]) => ({ name, practitioners }));
  },
  async facilitiesForService(specialty: string) {
    return demo.facilitiesForService(specialty);
  },
  async practitioners(facilityId?: string) {
    const all = demo.practitioners();
    return facilityId ? all.filter((p) => p.facilityId === facilityId) : all;
  },
  async slots(_facilityId: string, practitionerId: string, day: Date) {
    return demo.slots(practitionerId, day);
  },
  async slotsForService(facilityId: string, specialty: string, day: Date) {
    return demo.slotsForService(facilityId, specialty, day);
  },
  async appointments(patientId: string) {
    return demo.appointments(patientId);
  },
  async hasConflict(patientId: string, startsAt: string) {
    return demo.hasConflict(patientId, startsAt);
  },
  async book(input) {
    return demo.book(input);
  },
  async cancel(_patientId: string, appointmentId: string) {
    demo.cancel(appointmentId);
  },
  async confirmAttendance(appointmentId: string) {
    demo.confirmAttendance(appointmentId);
  },
  async token(patientId: string) {
    return demo.token(patientId);
  },
};

export const api: ApiClient = IS_DEMO ? demoApi : httpApi;
export const isDemo = IS_DEMO;
export { normalizeCedula };
