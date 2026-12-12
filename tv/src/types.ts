export interface TvCredentials {
  device_id: string;
  secret: string;
  screen: {
    code: string;
    name: string;
    facility_id: string;
    facility_name: string;
    has_pin?: boolean;
  };
}

export interface TvNowCalling {
  token: string;
  id_masked: string;
  id_display?: string;
  status: "LLAMADO" | "EN_CONSULTA" | "FINALIZADO";
}

export interface TvSpecialtyPanel {
  id: string;
  name: string;
  room: string;
  queue_state?: "ACTIVE" | "NO_QUEUE";
  active_rooms?: number;
  now_calling: TvNowCalling | null;
  next: Array<{
    token: string;
    id_masked?: string;
    id_display?: string;
    status: string;
  }>;
  wait: {
    ahead: number;
    rooms: number;
    estimated_min: number;
    range_min: [number, number];
    confidence: string;
    basis: string;
  };
}

export interface TvPriorityCall {
  call_id: string;
  specialty_id?: string | null;
  token: string;
  id_masked: string;
  id_display?: string;
  status: string;
  specialty: string;
  room: string;
  called_at: string;
}

export interface TvSnapshot {
  screen: { code: string; name: string };
  server_time: string;
  layout: {
    mode: string;
    grid: string;
    panels: number;
    pages: number;
    rotation_s: number;
    next_count?: number;
    idle_video_s: number;
  };
  state: "PRIORITY" | "NORMAL";
  priority: TvPriorityCall | null;
  specialties: TvSpecialtyPanel[];
  media: {
    music_playlist_id: string | null;
    music_volume: number;
    ducking: boolean;
  };
  video: {
    mode: string;
    playlist_id: string;
    muted: boolean;
    fallback: string;
    playlist?: Array<{
      id: string;
      title: string;
      url: string;
      duration_s: number;
    }>;
  };
}
