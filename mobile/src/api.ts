import { demo } from "./mock/db";

/**
 * The screens only talk to this object.
 *
 * Today it is the cold store: the app runs with no server, which is what lets
 * the flow be shown before the hospital has a public deployment. When the API
 * is reachable, implement the same methods over HTTP here and nothing else
 * changes.
 */
export const api = demo;

export const isDemo = true;

export type {
  DemoAppointment as Appointment,
  DemoFacility as Facility,
  DemoPatient as Patient,
  DemoPractitioner as Practitioner,
  DemoSlot as Slot,
  DemoToken as Token,
} from "./mock/db";

export { normalizeCedula } from "./mock/db";
