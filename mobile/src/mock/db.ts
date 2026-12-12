/**
 * Cold data for the demo build.
 *
 * Nothing here talks to the server: the app is fully usable offline and the
 * bookings you create live in localStorage, so the flow can be shown without a
 * VPS. `src/api.ts` exposes the same shape over HTTP for when the backend is
 * reachable.
 */

export interface DemoPatient {
  id: string;
  cedula: string;
  name: string;
  birthDate: string;
  sex: "F" | "M";
  phone: string;
}

export interface DemoPractitioner {
  id: string;
  name: string;
  specialty: string;
  facilityId: string;
  room?: string;
}

export interface DemoFacility {
  id: string;
  name: string;
  address: string;
  phone: string;
  distanceKm: number;
}

export interface DemoSlot {
  id: string;
  startsAt: string; // ISO
  endsAt: string;
  capacity: number;
  taken: number;
  practitionerId?: string;
}

export interface DemoAppointment {
  id: string;
  patientId: string;
  practitionerId: string;
  facilityId: string;
  facilityName?: string;
  practitionerName?: string;
  practitionerSpecialty?: string;
  slotId: string;
  startsAt: string;
  endsAt: string;
  status: "booked" | "cancelled" | "fulfilled";
  tokenNumber: number | null;
  tokenCode?: string | null;
  attendanceConfirmed?: boolean;
  attendanceConfirmedAt?: string;
}

export interface DemoToken {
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

const FACILITIES: DemoFacility[] = [
  {
    id: "fundahosta",
    name: "Fundahosta",
    address: "Calle 5, Sector Centro, Táriba, Táchira",
    phone: "+58 276 394 1122",
    distanceKm: 1.2,
  },
  {
    id: "puente-real",
    name: "Ambulatorio Urbano Puente Real",
    address: "Av. Marginal del Torbes, San Cristóbal",
    phone: "+58 276 341 2040",
    distanceKm: 3.4,
  },
  {
    id: "hospital-central",
    name: "Hospital Central de San Cristóbal",
    address: "Av. Lucio Oquendo, San Cristóbal",
    phone: "+58 276 346 8000",
    distanceKm: 4.8,
  },
  {
    id: "asic-capacho",
    name: "ASIC Capacho Nuevo",
    address: "Carrera 6 con Calle 4, Independencia",
    phone: "+58 276 788 1510",
    distanceKm: 7.5,
  },
];

const PRACTITIONERS: DemoPractitioner[] = [
  {
    id: "rondon",
    name: "Dra. María Fernanda Rondón",
    specialty: "Medicina General",
    facilityId: "fundahosta",
    room: "Consultorio 3",
  },
  {
    id: "perez",
    name: "Dr. José Gregorio Pérez",
    specialty: "Pediatría",
    facilityId: "fundahosta",
    room: "Consultorio 1",
  },
  {
    id: "mendoza",
    name: "Dra. Carmen Elena Mendoza",
    specialty: "Cardiología",
    facilityId: "fundahosta",
    room: "Consultorio 5",
  },
  {
    id: "vargas",
    name: "Dr. Luis Alberto Vargas",
    specialty: "Medicina General",
    facilityId: "puente-real",
    room: "Consultorio 2",
  },
  {
    id: "salazar",
    name: "Dra. Andreína Salazar",
    specialty: "Ginecología",
    facilityId: "puente-real",
    room: "Consultorio 4",
  },
  {
    id: "ramirez",
    name: "Dr. Carlos Eduardo Ramírez",
    specialty: "Cardiología",
    facilityId: "hospital-central",
    room: "Piso 2 · Cons. 8",
  },
  {
    id: "castillo",
    name: "Dra. Sofía Castillo",
    specialty: "Pediatría",
    facilityId: "hospital-central",
    room: "Piso 1 · Cons. 3",
  },
  {
    id: "morales",
    name: "Dr. Rafael Morales",
    specialty: "Traumatología",
    facilityId: "hospital-central",
    room: "Piso 3 · Cons. 1",
  },
  {
    id: "duarte",
    name: "Dra. Valentina Duarte",
    specialty: "Medicina General",
    facilityId: "asic-capacho",
    room: "Consultorio 1",
  },
  {
    id: "parra",
    name: "Dr. Miguel Ángel Parra",
    specialty: "Ginecología",
    facilityId: "asic-capacho",
    room: "Consultorio 2",
  },
];

const PATIENTS: DemoPatient[] = [
  {
    id: "p3",
    cedula: "V-19.500.123",
    name: "Freddy Acevedo",
    birthDate: "1985-05-10",
    sex: "M",
    phone: "+58 414 100 0003",
  },
  {
    id: "p1",
    cedula: "V-22.345.678",
    name: "Yonathan Briceño",
    birthDate: "1987-04-12",
    sex: "M",
    phone: "+58 414 100 0001",
  },
  {
    id: "p2",
    cedula: "V-18.765.432",
    name: "Karla Virginia Sequera",
    birthDate: "1992-09-03",
    sex: "F",
    phone: "+58 414 100 0002",
  },
];

const STORE_KEY = "spns_demo_appointments";
const MINUTES_PER_SLOT = 18;
const SLOT_CAPACITY = 3;

const read = (): DemoAppointment[] => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
  } catch {
    return [];
  }
};

const write = (items: DemoAppointment[]) =>
  localStorage.setItem(STORE_KEY, JSON.stringify(items));

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** Cédula as typed by people: "V-22345678", "v 22.345.678". */
export const normalizeCedula = (value: string) =>
  value.toUpperCase().replace(/[^VE0-9]/g, "").replace(/^([VE])/, "$1-");

const seedAppointments = (): DemoAppointment[] => {
  const stored = read();
  const freddyApptId = "fb8dbe85-3357-4eb9-af22-a61444b58059";
  const hasFreddy = stored.some((a) => a.id === freddyApptId);

  if (stored.length && hasFreddy) return stored;

  const freddyAppt: DemoAppointment = {
    id: freddyApptId,
    patientId: "p3",
    practitionerId: "rondon",
    facilityId: "fundahosta",
    slotId: "real-freddy-slot",
    startsAt: "2026-12-01T20:06:00+00:00",
    endsAt: "2026-12-01T20:24:00+00:00",
    status: "booked",
    tokenNumber: 16,
  };

  if (stored.length) {
    const updated = [...stored, freddyAppt];
    write(updated);
    return updated;
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 30, 0, 0);

  const seeded: DemoAppointment[] = [
    freddyAppt,
    {
      id: "a1",
      patientId: "p1",
      practitionerId: "rondon",
      facilityId: "fundahosta",
      slotId: "seeded",
      startsAt: tomorrow.toISOString(),
      endsAt: new Date(tomorrow.getTime() + MINUTES_PER_SLOT * 60000).toISOString(),
      status: "booked",
      tokenNumber: 14,
    },
  ];
  write(seeded);
  return seeded;
};

export const demo = {
  facilities: () => [...FACILITIES].sort((a, b) => a.distanceKm - b.distanceKm),
  practitioners: (facilityId?: string) =>
    facilityId
      ? PRACTITIONERS.filter((p) => p.facilityId === facilityId)
      : PRACTITIONERS,
  specialties: () =>
    Array.from(
      new Set(
        PRACTITIONERS.map((p) => p.specialty).filter(
          (s) => s !== "Medicina General",
        ),
      ),
    ),
  facilitiesForService: (specialty: string) => {
    const ids = new Set(
      PRACTITIONERS.filter((p) => p.specialty === specialty).map(
        (p) => p.facilityId,
      ),
    );
    return FACILITIES.filter((f) => ids.has(f.id)).sort(
      (a, b) => a.distanceKm - b.distanceKm,
    );
  },

  /** Looks a patient up by cédula. The demo has two; any other input fails. */
  patients: () => PATIENTS,
  patientByCedula: (cedula: string) => {
    const wanted = normalizeCedula(cedula);
    return PATIENTS.find((p) => normalizeCedula(p.cedula) === wanted) ?? null;
  },

  /** Slots for a day, generated the way the hospital schedules them. */
  slots: (practitionerId: string, day: Date): DemoSlot[] => {
    const booked = seedAppointments().filter(
      (a) =>
        a.status === "booked" &&
        a.practitionerId === practitionerId &&
        sameDay(new Date(a.startsAt), day),
    );
    const taken = (start: Date) =>
      booked.filter((a) => new Date(a.startsAt).getTime() === start.getTime())
        .length;

    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    if (isWeekend) return [];

    const slots: DemoSlot[] = [];
    for (let hour = 8; hour < 12; hour++) {
      for (let minute = 0; minute < 60; minute += MINUTES_PER_SLOT) {
        const start = new Date(day);
        start.setHours(hour, minute, 0, 0);
        if (start < new Date()) continue;
        slots.push({
          id: `${practitionerId}-${start.toISOString()}`,
          startsAt: start.toISOString(),
          endsAt: new Date(start.getTime() + MINUTES_PER_SLOT * 60000).toISOString(),
          capacity: SLOT_CAPACITY,
          taken: taken(start),
        });
      }
    }
    return slots;
  },

  /** Slots for a service at a facility on a given day, auto-assigning an available practitioner. */
  slotsForService: (
    facilityId: string,
    specialty: string,
    day: Date,
  ): DemoSlot[] => {
    const doctors = PRACTITIONERS.filter(
      (p) => p.facilityId === facilityId && p.specialty === specialty,
    );
    if (!doctors.length) return [];

    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    if (isWeekend) return [];

    const byTime = new Map<string, DemoSlot>();
    for (const doctor of doctors) {
      const doctorSlots = demo.slots(doctor.id, day);
      for (const s of doctorSlots) {
        const existing = byTime.get(s.startsAt);
        const free = s.capacity - s.taken;
        if (!existing) {
          byTime.set(s.startsAt, {
            ...s,
            practitionerId: free > 0 ? doctor.id : undefined,
          });
        } else {
          const totalCapacity = existing.capacity + s.capacity;
          const totalTaken = existing.taken + s.taken;
          byTime.set(s.startsAt, {
            ...existing,
            capacity: totalCapacity,
            taken: totalTaken,
            practitionerId:
              existing.practitionerId ?? (free > 0 ? doctor.id : undefined),
          });
        }
      }
    }
    return Array.from(byTime.values()).sort((a, b) =>
      a.startsAt.localeCompare(b.startsAt),
    );
  },

  appointments: (patientId: string) =>
    seedAppointments()
      .filter((a) => a.patientId === patientId)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),

  hasConflict: (patientId: string, startsAt: string) =>
    seedAppointments().some(
      (a) =>
        a.patientId === patientId &&
        a.status === "booked" &&
        a.startsAt === startsAt,
    ),

  book: (input: {
    patientId: string;
    practitionerId: string;
    facilityId: string;
    slot: DemoSlot;
  }): DemoAppointment => {
    const items = seedAppointments();
    const appointment: DemoAppointment = {
      id: `a-${Date.now()}`,
      patientId: input.patientId,
      practitionerId: input.practitionerId,
      facilityId: input.facilityId,
      slotId: input.slot.id,
      startsAt: input.slot.startsAt,
      endsAt: input.slot.endsAt,
      status: "booked",
      tokenNumber: 15 + items.filter((a) => a.status === "booked").length,
    };
    write([...items, appointment]);
    return appointment;
  },

  cancel: (id: string) => {
    write(
      seedAppointments().map((a) =>
        a.id === id ? { ...a, status: "cancelled" as const } : a,
      ),
    );
  },

  confirmAttendance: (id: string) => {
    const now = new Date().toISOString();
    write(
      seedAppointments().map((a) =>
        a.id === id
          ? { ...a, attendanceConfirmed: true, attendanceConfirmedAt: now }
          : a,
      ),
    );
  },

  /** Today's queue position, used by the "mi turno" card. */
  token: (patientId: string): DemoToken | null => {
    const today = new Date();
    const appointment = seedAppointments()
      .filter(
        (a) =>
          a.patientId === patientId &&
          a.status === "booked" &&
          sameDay(new Date(a.startsAt), today),
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    if (!appointment?.tokenNumber) return null;
    const ahead = seedAppointments().filter(
      (a) =>
        a.status === "booked" &&
        a.tokenNumber! < appointment.tokenNumber! &&
        sameDay(new Date(a.startsAt), today),
    ).length;
    return {
      number: appointment.tokenNumber,
      code:
        appointment.tokenCode ??
        `TUR-${String(appointment.tokenNumber).padStart(3, "0")}`,
      specialty: appointment.practitionerSpecialty,
      appointmentId: appointment.id,
      facilityId: appointment.facilityId,
      facilityName: appointment.facilityName,
      practitionerName: appointment.practitionerName,
      startsAt: appointment.startsAt,
      status: "waiting",
      ahead,
    };
  },
};
