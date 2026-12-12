import type { TvCredentials, TvSnapshot } from "./types";

export const DEMO_ACCESS_CODE = "ABC123";

export const DEMO_CREDENTIALS: TvCredentials = {
  device_id: "demo-device",
  secret: "demo-secret",
  screen: {
    code: "DEMO",
    name: "Modo Demostración",
    facility_id: "demo-facility",
    facility_name: "Hospital Central de San Cristóbal (Demo)",
    has_pin: false,
  },
};

const BASE_SPECIALTIES = [
  { name: "Medicina Integral", prefix: "MED", room: "Consultorio 1", avg: 12 },
  { name: "Pediatría", prefix: "PED", room: "Consultorio 2", avg: 15 },
  { name: "Ginecología", prefix: "GIN", room: "Consultorio 3", avg: 18 },
  { name: "Cardiología", prefix: "CAR", room: "Consultorio 4", avg: 20 },
  { name: "Odontología", prefix: "ODO", room: "Consultorio 5", avg: 15 },
  { name: "Traumatología", prefix: "TRA", room: "Consultorio 6", avg: 15 },
  { name: "Oftalmología", prefix: "OFT", room: "Consultorio 7", avg: 14 },
  { name: "Neumonología", prefix: "NEU", room: "Consultorio 8", avg: 18 },
];

export function buildDemoSnapshot(tick: number): TvSnapshot {
  const activeIdx = tick % BASE_SPECIALTIES.length;
  const activeTurnNum = Math.floor(tick / BASE_SPECIALTIES.length) + 1;

  const specialties = BASE_SPECIALTIES.map((spec, idx) => {
    const baseNum = activeTurnNum + (idx < activeIdx ? 1 : 0);
    const pad = (n: number) => `${spec.prefix}-${String(n).padStart(3, "0")}`;
    const cedula = (n: number) => `V-${18000000 + (idx + 1) * 1000 + n * 137}`;
    const isCurrentCall = idx === activeIdx;

    return {
      id: `demo-${spec.prefix}`,
      name: spec.name,
      room: spec.room,
      queue_state: "ACTIVE" as const,
      active_rooms: 1,
      now_calling: {
        token: pad(baseNum),
        id_masked: `V-***.***-${String(18000000 + (idx + 1) * 1000 + baseNum * 137).slice(-4)}`,
        id_display: cedula(baseNum),
        status: (isCurrentCall ? "LLAMADO" : "EN_CONSULTA") as "LLAMADO" | "EN_CONSULTA",
      },
      next: [1, 2, 3, 4, 5].map((offset) => ({
        token: pad(baseNum + offset),
        id_masked: `V-***.***-${String(18000000 + (idx + 1) * 1000 + (baseNum + offset) * 137).slice(-4)}`,
        id_display: cedula(baseNum + offset),
        status: "PRÓXIMO",
      })),
      wait: {
        ahead: 5,
        rooms: 1,
        estimated_min: 5 * spec.avg,
        range_min: [5 * (spec.avg - 3), 5 * (spec.avg + 4)] as [number, number],
        confidence: "baja",
        basis: "demo",
      },
    };
  });

  const activeData = specialties[activeIdx];
  return {
    screen: { code: "DEMO", name: "Modo Demostración" },
    server_time: new Date().toISOString(),
    layout: {
      mode: "specialty_grid",
      grid: "2x2",
      panels: 4,
      pages: 2,
      rotation_s: 4,
      next_count: 5,
      idle_video_s: 60,
    },
    state: "PRIORITY",
    priority: {
      call_id: `demo-call-${tick}`,
      specialty_id: activeData.id,
      token: activeData.now_calling.token,
      id_masked: activeData.now_calling.id_masked,
      id_display: activeData.now_calling.id_display,
      status: "LLAMADO",
      specialty: activeData.name,
      room: activeData.room,
      called_at: new Date().toISOString(),
    },
    specialties,
    media: {
      music_playlist_id: null,
      music_volume: 0,
      ducking: false,
    },
    video: {
      mode: "background",
      playlist_id: "institucional",
      muted: true,
      fallback: "institucional.mp4",
    },
  };
}
