import dayjs from "dayjs";

const STORAGE_KEY = "care_patient_attendance_confirmed";

function readConfirmedMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function isAttendanceConfirmed(appointmentId: string): boolean {
  const map = readConfirmedMap();
  return Boolean(map[appointmentId]);
}

export function confirmAttendance(appointmentId: string): void {
  const map = readConfirmedMap();
  map[appointmentId] = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

export function getDaysUntilAppointment(startDatetime: string): number {
  const target = dayjs(startDatetime).startOf("day");
  const today = dayjs().startOf("day");
  return target.diff(today, "day");
}

export function shouldAutoCancelUnconfirmed(
  appointmentId: string,
  startDatetime: string,
  createdDate?: string,
): boolean {
  if (isAttendanceConfirmed(appointmentId)) return false;

  const start = dayjs(startDatetime);
  const now = dayjs();
  const hoursUntil = start.diff(now, "hour", true);

  // Only auto-cancel if the appointment was created > 24h before start
  // and is now within 12 hours of starting without confirmation.
  if (createdDate) {
    const bookedAheadHours = start.diff(dayjs(createdDate), "hour", true);
    if (bookedAheadHours < 24) return false;
  }

  return hoursUntil > 0 && hoursUntil <= 12;
}
