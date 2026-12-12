import careConfig from "@careConfig";
import { IDetectedBarcode, Scanner } from "@yudiel/react-qr-scanner";
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  Film,
  KeyRound,
  ListVideo,
  Pencil,
  Plus,
  Search,
  Trash2,
  Tv,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import Page from "@/components/Common/Page";

import { LocalStorageKeys } from "@/common/constants";

const SCREENS_PER_PAGE = 4;

async function tvApiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ data?: T }> {
  const token = localStorage.getItem(LocalStorageKeys.accessToken);
  const res = await fetch(`${careConfig.apiUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as T;
  return { data };
}

interface TvScreenItem {
  id: string;
  code: string;
  name: string;
  facility_id: string;
  facility_name: string;
  is_active: boolean;
  is_linked: boolean;
  panels: number;
  rotation_s: number;
  next_count: number;
  idle_video_s: number;
  auto_call_first: boolean;
  video_playlist_obj_id?: string | null;
  video_playlist_name?: string | null;
  last_heartbeat_at: string | null;
  specialty_ids: string[];
  location_ids: string[];
  resource_ids: string[];
}

interface FacilitySpecialtyItem {
  id: string;
  name: string;
  shorthand: string;
  room_label: string;
  display_order: number;
  avg_consult_min: number;
  is_sensitive: boolean;
}

interface FacilityLocationOption {
  id: string;
  name: string;
  form: string;
}

interface FacilityResourceOption {
  id: string;
  name: string;
  resource_type: string;
  location_name: string | null;
  service_name: string | null;
  queue_names: string[];
}

interface FacilityTvOptionsResponse {
  specialties: FacilitySpecialtyItem[];
  locations: FacilityLocationOption[];
  resources: FacilityResourceOption[];
}

interface TvPlaylistVideoItem {
  id: string;
  title: string;
  original_filename: string;
  url: string;
  duration_seconds: number;
  display_order: number;
  is_active: boolean;
  status: "converting" | "ready" | "failed";
  error_message: string;
  created_at: string;
}

interface TvVideoPlaylistEntry {
  id: string;
  video_id: string;
  title: string;
  url: string;
  duration_seconds: number;
  status: string;
  is_active: boolean;
  display_order: number;
}

interface TvVideoPlaylist {
  id: string;
  name: string;
  description: string;
  is_default: boolean;
  screens_count: number;
  items: TvVideoPlaylistEntry[];
}

interface SearchOption {
  id: string;
  label: string;
  sublabel?: string;
}

function SearchMultiSelect({
  label,
  helperText,
  placeholder,
  emptyLabel,
  allSelectedLabel,
  options,
  selectedIds,
  onAdd,
  onRemove,
  onClear,
}: {
  label: string;
  helperText?: string;
  placeholder: string;
  emptyLabel: string;
  allSelectedLabel: string;
  options: SearchOption[];
  selectedIds: string[];
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const selectedMap = useMemo(
    () => new Map(options.map((opt) => [opt.id, opt])),
    [options],
  );

  const availableOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((opt) => {
      if (selectedIds.includes(opt.id)) return false;
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
      );
    });
  }, [options, selectedIds, query]);

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="block text-sm font-semibold text-slate-800">
            {label}
          </Label>
          {helperText && (
            <p className="text-xs text-slate-500">{helperText}</p>
          )}
        </div>
        {selectedIds.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-slate-600 hover:text-slate-900"
            onClick={onClear}
          >
            Mostrar todas ({selectedIds.length})
          </Button>
        )}
      </div>

      {options.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {emptyLabel}
        </p>
      ) : (
        <div className="relative">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              placeholder={placeholder}
              className="pl-9 pr-3 focus-visible:ring-[#00a3ff]/40"
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
            />
          </div>

          {open && (
            <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
              {availableOptions.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-500">
                  {selectedIds.length === options.length
                    ? "Ya agregaste todas las opciones disponibles."
                    : "No se encontraron coincidencias."}
                </div>
              ) : (
                availableOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[#00a3ff]/10 hover:text-[#03254c]"
                    onClick={() => {
                      onAdd(opt.id);
                      setQuery("");
                      setOpen(false);
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">
                        {opt.label}
                      </p>
                      {opt.sublabel && (
                        <p className="truncate text-xs text-slate-500">
                          {opt.sublabel}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#00a3ff]/10 px-2 py-0.5 text-xs font-semibold text-[#008fe6]">
                      <Plus className="size-3" />
                      Añadir
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {selectedIds.length === 0 ? (
        <div className="flex items-center">
          <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
            {allSelectedLabel}
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 pt-0.5">
          {selectedIds.map((id) => {
            const opt = selectedMap.get(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#00a3ff]/35 bg-[#00a3ff]/10 px-2.5 py-1 text-xs font-medium text-[#03254c]"
              >
                <span className="max-w-[240px] truncate">
                  {opt ? opt.label : id}
                </span>
                <button
                  type="button"
                  aria-label={`Quitar ${opt ? opt.label : id}`}
                  className="rounded p-0.5 text-[#008fe6] hover:bg-[#00a3ff]/20 hover:text-[#03254c]"
                  onClick={() => onRemove(id)}
                >
                  <X className="size-3.5" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TvCitasSettings({ facilityId }: { facilityId: string }) {
  const [screens, setScreens] = useState<TvScreenItem[]>([]);
  const [specialties, setSpecialties] = useState<FacilitySpecialtyItem[]>([]);
  const [locations, setLocations] = useState<FacilityLocationOption[]>([]);
  const [resources, setResources] = useState<FacilityResourceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [linkCodes, setLinkCodes] = useState<
    Record<string, { code: string; expires_at: string }>
  >({});
  const [linkingScreen, setLinkingScreen] = useState<TvScreenItem | null>(null);
  const [detailScreenId, setDetailScreenId] = useState<string | null>(null);
  const [linkMode, setLinkMode] = useState<"qr" | "code">("qr");
  const [pairingQr, setPairingQr] = useState(false);

  // Filtro y paginación de pantallas (máx 4 por página)
  const [screenSearch, setScreenSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(0);

  // Crear nueva pantalla TV
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newResourceIds, setNewResourceIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Programación de videos (WebM)
  const [videos, setVideos] = useState<TvPlaylistVideoItem[]>([]);
  const [videoTitle, setVideoTitle] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadVideos = useCallback(async () => {
    try {
      const res = await tvApiRequest<{ results: TvPlaylistVideoItem[] }>(
        `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/videos/`,
        { method: "GET" },
      );
      if (res.data?.results) {
        setVideos(res.data.results);
      }
    } catch {
      // Silenciar si aún no hay videos
    }
  }, [facilityId]);

  // Plantillas reutilizables de programación
  const [playlists, setPlaylists] = useState<TvVideoPlaylist[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<{
    id: string;
    name: string;
    description: string;
    is_default: boolean;
    video_ids: string[];
  } | null>(null);
  const [savingPlaylist, setSavingPlaylist] = useState(false);

  const loadPlaylists = useCallback(async () => {
    try {
      const res = await tvApiRequest<{ results: TvVideoPlaylist[] }>(
        `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/playlists/`,
        { method: "GET" },
      );
      if (res.data?.results) {
        setPlaylists(res.data.results);
      }
    } catch {
      // Silenciar si aún no hay listas
    }
  }, [facilityId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [screensRes, optionsRes] = await Promise.all([
        tvApiRequest<TvScreenItem[]>(
          `/api/tv_signage/v1/admin/tv-citas/screens/?facility_id=${facilityId}`,
          { method: "GET" },
        ),
        tvApiRequest<FacilityTvOptionsResponse>(
          `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/options/`,
          { method: "GET" },
        ),
      ]);
      if (screensRes.data) {
        setScreens(
          screensRes.data.map((s) => ({
            ...s,
            location_ids: s.location_ids || [],
            resource_ids: s.resource_ids || [],
          })),
        );
      }
      if (optionsRes.data) {
        setSpecialties(optionsRes.data.specialties || []);
        setLocations(optionsRes.data.locations || []);
        setResources(optionsRes.data.resources || []);
      }
    } catch {
      toast.error("No se pudo cargar la configuración de App TV");
    } finally {
      setLoading(false);
    }
  }, [facilityId]);

  useEffect(() => {
    void loadData();
    void loadVideos();
    void loadPlaylists();
  }, [loadData, loadVideos, loadPlaylists]);

  useEffect(() => {
    if (!videos.some((v) => v.status === "converting")) return;
    const timer = window.setInterval(() => {
      void loadVideos();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [videos, loadVideos]);

  const handleUploadVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = videoFileInputRef.current?.files?.[0];
    if (!file) {
      toast.error("Selecciona un archivo de video para subir.");
      return;
    }
    setUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (videoTitle.trim()) {
        formData.append("title", videoTitle.trim());
      }
      const token = localStorage.getItem(LocalStorageKeys.accessToken);
      const res = await fetch(
        `${careConfig.apiUrl}/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/videos/`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        },
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      toast.success("Video subido. Convirtiendo a WebM en segundo plano...");
      setVideoTitle("");
      if (videoFileInputRef.current) videoFileInputRef.current.value = "";
      await loadVideos();
    } catch {
      toast.error("No se pudo subir el video.");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleToggleVideoActive = async (video: TvPlaylistVideoItem) => {
    try {
      await tvApiRequest(
        `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/videos/${video.id}/`,
        {
          method: "PATCH",
          body: JSON.stringify({ is_active: !video.is_active }),
        },
      );
      await loadVideos();
    } catch {
      toast.error("No se pudo actualizar el estado del video.");
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      const token = localStorage.getItem(LocalStorageKeys.accessToken);
      const res = await fetch(
        `${careConfig.apiUrl}/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/videos/${videoId}/`,
        {
          method: "DELETE",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success("Video eliminado.");
      await loadVideos();
      await loadPlaylists();
    } catch {
      toast.error("No se pudo eliminar el video.");
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) {
      toast.error("Ingresa un nombre para la plantilla.");
      return;
    }
    setCreatingPlaylist(true);
    try {
      await tvApiRequest(
        `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/playlists/`,
        {
          method: "POST",
          body: JSON.stringify({
            name: newPlaylistName.trim(),
            video_ids: videos.map((v) => v.id),
          }),
        },
      );
      setNewPlaylistName("");
      toast.success("Plantilla de programación creada.");
      await loadPlaylists();
    } catch {
      toast.error("No se pudo crear la plantilla.");
    } finally {
      setCreatingPlaylist(false);
    }
  };

  const handleDuplicatePlaylist = async (playlistId: string) => {
    try {
      await tvApiRequest(
        `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/playlists/${playlistId}/duplicate/`,
        { method: "POST" },
      );
      toast.success("Plantilla duplicada.");
      await loadPlaylists();
    } catch {
      toast.error("No se pudo duplicar la plantilla.");
    }
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    try {
      const token = localStorage.getItem(LocalStorageKeys.accessToken);
      const res = await fetch(
        `${careConfig.apiUrl}/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/playlists/${playlistId}/`,
        {
          method: "DELETE",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success("Plantilla eliminada.");
      await loadPlaylists();
      await loadData();
    } catch {
      toast.error("No se pudo eliminar la plantilla.");
    }
  };

  const handleSaveEditingPlaylist = async () => {
    if (!editingPlaylist) return;
    if (!editingPlaylist.name.trim()) {
      toast.error("El nombre no puede estar vacío.");
      return;
    }
    setSavingPlaylist(true);
    try {
      await tvApiRequest(
        `/api/tv_signage/v1/admin/tv-citas/facilities/${facilityId}/playlists/${editingPlaylist.id}/`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: editingPlaylist.name.trim(),
            description: editingPlaylist.description.trim(),
            is_default: editingPlaylist.is_default,
            video_ids: editingPlaylist.video_ids,
          }),
        },
      );
      toast.success("Plantilla actualizada.");
      setEditingPlaylist(null);
      await loadPlaylists();
      await loadData();
    } catch {
      toast.error("No se pudo guardar la plantilla.");
    } finally {
      setSavingPlaylist(false);
    }
  };

  const queueOptions = useMemo<SearchOption[]>(
    () =>
      resources.map((res) => ({
        id: res.id,
        label: res.name,
        sublabel: res.queue_names?.length
          ? `Colas: ${res.queue_names.join(", ")}`
          : res.location_name || res.resource_type,
      })),
    [resources],
  );

  const locationOptions = useMemo<SearchOption[]>(
    () =>
      locations.map((loc) => ({
        id: loc.id,
        label: loc.name,
        sublabel: loc.form,
      })),
    [locations],
  );

  const specialtyOptions = useMemo<SearchOption[]>(
    () =>
      specialties.map((spec) => ({
        id: spec.id,
        label: `${spec.shorthand} · ${spec.name}`,
        sublabel: spec.room_label,
      })),
    [specialties],
  );

  const filteredScreens = useMemo(() => {
    const q = screenSearch.trim().toLowerCase();
    if (!q) return screens;
    return screens.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q),
    );
  }, [screens, screenSearch]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredScreens.length / SCREENS_PER_PAGE),
  );
  const safePage = Math.min(currentPage, totalPages - 1);
  const pageStart = safePage * SCREENS_PER_PAGE;
  const pagedScreens = filteredScreens.slice(
    pageStart,
    pageStart + SCREENS_PER_PAGE,
  );

  const detailScreen = useMemo(
    () => screens.find((s) => s.id === detailScreenId) || null,
    [screens, detailScreenId],
  );

  useEffect(() => {
    setCurrentPage(0);
  }, [screenSearch]);

  async function handleCreateScreen(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim()) return;
    setCreating(true);
    try {
      const res = await tvApiRequest<TvScreenItem>(
        "/api/tv_signage/v1/admin/tv-citas/screens/",
        {
          method: "POST",
          body: JSON.stringify({
            facility_id: facilityId,
            name: newName.trim(),
            code: newCode.trim(),
            resource_ids: newResourceIds,
          }),
        },
      );
      if (res.data) {
        setScreens((prev) => [...prev, res.data!]);
        setNewName("");
        setNewCode("");
        setNewResourceIds([]);
        toast.success("Pantalla TV creada");
      }
    } catch {
      toast.error(
        "No se pudo crear la pantalla (verifica que el código no exista)",
      );
    } finally {
      setCreating(false);
    }
  }

  function updateLocalScreen(id: string, patch: Partial<TvScreenItem>) {
    setScreens((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  }

  function addItemToScreen(
    screen: TvScreenItem,
    field: "specialty_ids" | "location_ids" | "resource_ids",
    itemId: string,
  ) {
    const current = screen[field] || [];
    if (current.includes(itemId)) return;
    updateLocalScreen(screen.id, { [field]: [...current, itemId] });
  }

  function removeItemFromScreen(
    screen: TvScreenItem,
    field: "specialty_ids" | "location_ids" | "resource_ids",
    itemId: string,
  ) {
    const current = screen[field] || [];
    updateLocalScreen(screen.id, {
      [field]: current.filter((id) => id !== itemId),
    });
  }

  async function handleSaveScreen(screen: TvScreenItem) {
    setSavingId(screen.id);
    try {
      const res = await tvApiRequest<TvScreenItem>(
        `/api/tv_signage/v1/admin/tv-citas/screens/${screen.id}/`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: screen.name,
            code: screen.code,
            panels: Number(screen.panels) || 4,
            rotation_s: Number(screen.rotation_s) || 10,
            next_count: Number(screen.next_count) || 5,
            idle_video_s: Number(screen.idle_video_s) || 25,
            is_active: screen.is_active,
            video_playlist_obj_id: screen.video_playlist_obj_id || null,
            specialty_ids: screen.specialty_ids,
            location_ids: screen.location_ids,
            resource_ids: screen.resource_ids,
          }),
        },
      );
      if (res.data) {
        updateLocalScreen(screen.id, res.data);
        toast.success(`Pantalla "${screen.name}" actualizada`);
      }
    } catch {
      toast.error("Error al guardar configuración de la pantalla");
    } finally {
      setSavingId(null);
    }
  }

  async function handleGenerateCode(screenId: string) {
    try {
      const res = await tvApiRequest<{ code: string; expires_at: string }>(
        `/api/tv_signage/v1/admin/tv-citas/screens/${screenId}/link-code/`,
        { method: "POST" },
      );
      if (res.data) {
        setLinkCodes((prev) => ({ ...prev, [screenId]: res.data! }));
        toast.success(`Código generado: ${res.data.code}`);
      }
    } catch {
      toast.error("No se pudo generar el código de vinculación");
    }
  }

  async function handleRevoke(screenId: string) {
    try {
      await tvApiRequest(
        `/api/tv_signage/v1/admin/tv-citas/screens/${screenId}/revoke/`,
        { method: "POST" },
      );
      updateLocalScreen(screenId, { is_linked: false });
      toast.success("Pantalla desvinculada");
    } catch {
      toast.error("No se pudo desvincular la pantalla");
    }
  }

  function openLinkModal(screen: TvScreenItem) {
    setLinkingScreen(screen);
    setLinkMode("qr");
  }

  async function handleQrScan(detected: IDetectedBarcode[]) {
    if (!linkingScreen || pairingQr) return;
    const rawValue = detected[0]?.rawValue?.trim();
    if (!rawValue) return;
    setPairingQr(true);
    try {
      await tvApiRequest<{ status: string }>(
        `/api/tv_signage/v1/admin/tv-citas/screens/${linkingScreen.id}/pair-qr/`,
        {
          method: "POST",
          body: JSON.stringify({ qr_payload: rawValue }),
        },
      );
      updateLocalScreen(linkingScreen.id, { is_linked: true });
      toast.success(`TV "${linkingScreen.name}" vinculada correctamente`);
      setLinkingScreen(null);
    } catch {
      toast.error("QR inválido o expirado. Intenta nuevamente.");
    } finally {
      setPairingQr(false);
    }
  }

  return (
    <Page title="App TV — Pantallas de sala de espera">
      <div className="space-y-6">
        {/* Crear nueva pantalla */}
        <Card className="border-slate-200/90 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              <span className="flex size-7 items-center justify-center rounded-lg bg-[#00a3ff]/10 text-[#008fe6]">
                <Tv className="size-4" />
              </span>
              Agregar nueva pantalla TV
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateScreen} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="tv-new-name" className="block leading-snug">
                    Nombre de la pantalla / sala
                  </Label>
                  <Input
                    id="tv-new-name"
                    placeholder="Ej. Sala Pediatría PB"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tv-new-code" className="block leading-snug">
                    Identificador interno
                  </Label>
                  <Input
                    id="tv-new-code"
                    placeholder="Ej. TV-PB-01"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={creating}
                  className="w-full sm:w-auto bg-[#00a3ff] hover:bg-[#008fe6] text-white"
                >
                  {creating ? "Creando..." : "Crear pantalla TV"}
                </Button>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <SearchMultiSelect
                  label="Colas que mostrará esta TV"
                  helperText="Busca y añade una o más colas del establecimiento."
                  placeholder="Buscar cola por nombre, servicio o consultorio..."
                  emptyLabel="Este establecimiento aún no tiene colas ni agendas configuradas."
                  allSelectedLabel="Mostrará todas las colas del establecimiento"
                  options={queueOptions}
                  selectedIds={newResourceIds}
                  onAdd={(id) =>
                    setNewResourceIds((prev) =>
                      prev.includes(id) ? prev : [...prev, id],
                    )
                  }
                  onRemove={(id) =>
                    setNewResourceIds((prev) => prev.filter((x) => x !== id))
                  }
                  onClear={() => setNewResourceIds([])}
                />
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Barra de lista + buscador + contador */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pantallas configuradas ({filteredScreens.length})
            </h2>
            <p className="text-xs text-slate-500">
              Mostrando hasta {SCREENS_PER_PAGE} pantallas por página.
            </p>
          </div>
          {screens.length > 0 && (
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={screenSearch}
                onChange={(e) => setScreenSearch(e.target.value)}
                placeholder="Filtrar pantallas..."
                className="pl-9 bg-white"
              />
            </div>
          )}
        </div>

        {/* Lista paginada */}
        {loading ? (
          <p className="text-sm text-slate-500">Cargando pantallas...</p>
        ) : filteredScreens.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-slate-500">
              {screens.length === 0
                ? "No hay pantallas TV configuradas en este establecimiento todavía."
                : "No hay pantallas que coincidan con tu búsqueda."}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {pagedScreens.map((screen) => {
              const queuesCount = screen.resource_ids.length;
              return (
                <Card
                  key={screen.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailScreenId(screen.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetailScreenId(screen.id);
                    }
                  }}
                  className="cursor-pointer border-slate-200/90 bg-white shadow-xs transition-all hover:border-[#00a3ff]/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a3ff]/50"
                >
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#00a3ff]/10 text-[#008fe6]">
                          <Tv className="size-4" />
                        </span>
                        <span className="font-semibold text-slate-900">
                          {screen.name}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono text-slate-600">
                          {screen.code}
                        </span>
                        <Badge
                          variant={screen.is_linked ? "primary" : "secondary"}
                        >
                          {screen.is_linked
                            ? "TV Vinculada"
                            : "Pendiente de vincular"}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 pl-10">
                        {queuesCount > 0
                          ? `${queuesCount} ${queuesCount === 1 ? "cola asignada" : "colas asignadas"}`
                          : "Todas las colas del establecimiento"}
                        {screen.last_heartbeat_at
                          ? ` · Última conexión: ${new Date(screen.last_heartbeat_at).toLocaleString()}`
                          : ""}
                      </p>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2 pl-10 sm:pl-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="border-[#00a3ff]/40 text-[#03254c] hover:bg-[#00a3ff]/10"
                        onClick={() => openLinkModal(screen)}
                      >
                        Vincular TV
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="bg-[#00a3ff] hover:bg-[#008fe6] text-white"
                        onClick={() => setDetailScreenId(screen.id)}
                      >
                        <Eye className="size-4" />
                        <span>Ver detalle</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            {/* Controles de paginación */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                <span className="text-xs font-medium tabular-nums text-slate-500">
                  {pageStart + 1}–
                  {Math.min(
                    pageStart + SCREENS_PER_PAGE,
                    filteredScreens.length,
                  )}{" "}
                  / {filteredScreens.length}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={safePage === 0}
                    onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronLeft className="size-4" />
                    <span className="hidden sm:inline">Anterior</span>
                  </Button>
                  <span className="text-xs font-semibold tabular-nums text-slate-700">
                    {safePage + 1} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    disabled={safePage >= totalPages - 1}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages - 1, p + 1))
                    }
                  >
                    <span className="hidden sm:inline">Siguiente</span>
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Film className="size-4 text-sky-600" />
              Programación de videos para sala de espera (WebM)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-600">
              Los videos subidos se convierten automáticamente a formato{" "}
              <strong>WebM</strong> y se reproducen en secuencia cuando la TV
              está en espera. Si llega un nuevo turno, la pantalla cambia de
              forma suave para mostrarlo.
            </p>
            <form
              onSubmit={handleUploadVideo}
              className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1">
                <Label className="text-xs text-slate-600">
                  Título (opcional)
                </Label>
                <Input
                  placeholder="Ej. Prevención dengue / Horarios de atención"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                />
              </div>
              <div className="flex-1 space-y-1">
                <Label className="text-xs text-slate-600">
                  Archivo de video (MP4, MOV, WebM...)
                </Label>
                <Input
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/*"
                />
              </div>
              <Button type="submit" disabled={uploadingVideo}>
                <Upload className="mr-1.5 size-4" />
                {uploadingVideo ? "Subiendo..." : "Subir video"}
              </Button>
            </form>

            {videos.length === 0 ? (
              <p className="text-sm text-slate-500">
                Aún no hay videos cargados para esta sede.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {videos.map((video) => (
                  <div
                    key={video.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-slate-900">
                          {video.title}
                        </span>
                        <Badge
                          variant={
                            video.status === "ready"
                              ? "primary"
                              : video.status === "converting"
                                ? "secondary"
                                : "destructive"
                          }
                        >
                          {video.status === "ready"
                            ? "Listo (WebM)"
                            : video.status === "converting"
                              ? "Convirtiendo a WebM..."
                              : "Error"}
                        </Badge>
                        {!video.is_active && (
                          <Badge variant="outline">Pausado</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {video.original_filename}
                        {video.duration_seconds > 0
                          ? ` · ${video.duration_seconds}s`
                          : ""}
                      </p>
                      {video.status === "failed" && video.error_message && (
                        <p className="mt-0.5 text-xs text-red-600">
                          {video.error_message}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleVideoActive(video)}
                      >
                        {video.is_active ? "Pausar" : "Activar"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => void handleDeleteVideo(video.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ListVideo className="size-4 text-sky-600" />
              Plantillas de programación (Listas reutilizables)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-600">
              Crea listas reutilizables, duplícalas para hacer variantes y
              asigna la plantilla deseada a cada pantalla TV sin volver a subir
              videos.
            </p>
            <form
              onSubmit={handleCreatePlaylist}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1">
                <Label className="text-xs text-slate-600">
                  Nombre de la plantilla
                </Label>
                <Input
                  placeholder="Ej. Sala General / Pediatría / Campaña Dengue"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={creatingPlaylist}>
                <Plus className="mr-1.5 size-4" />
                {creatingPlaylist ? "Creando..." : "Crear plantilla"}
              </Button>
            </form>

            {playlists.length === 0 ? (
              <p className="text-sm text-slate-500">
                Sin plantillas creadas. Las TVs usarán todos los videos activos
                de la sede hasta que crees o asignes una plantilla.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {playlists.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-900">
                          {pl.name}
                        </span>
                        {pl.is_default && (
                          <Badge variant="primary">Por defecto</Badge>
                        )}
                        <Badge variant="secondary">
                          {pl.items.length} video(s)
                        </Badge>
                        {pl.screens_count > 0 && (
                          <Badge variant="outline">
                            {pl.screens_count} TV(s)
                          </Badge>
                        )}
                      </div>
                      {pl.items.length > 0 && (
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {pl.items.map((it) => it.title).join(" → ")}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setEditingPlaylist({
                            id: pl.id,
                            name: pl.name,
                            description: pl.description,
                            is_default: pl.is_default,
                            video_ids: pl.items.map((it) => it.video_id),
                          })
                        }
                      >
                        <Pencil className="mr-1 size-3.5" />
                        Editar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleDuplicatePlaylist(pl.id)}
                      >
                        <Copy className="mr-1 size-3.5" />
                        Duplicar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => void handleDeletePlaylist(pl.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal de detalle y configuración completa de la pantalla */}
      <Dialog
        open={Boolean(detailScreen)}
        onOpenChange={(open) => {
          if (!open) setDetailScreenId(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {detailScreen && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <DialogTitle className="text-lg">
                    {detailScreen.name}
                  </DialogTitle>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono text-slate-600">
                    {detailScreen.code}
                  </span>
                  <Badge
                    variant={detailScreen.is_linked ? "primary" : "secondary"}
                  >
                    {detailScreen.is_linked
                      ? "TV Vinculada"
                      : "Pendiente de vincular"}
                  </Badge>
                </div>
                <DialogDescription>
                  Configura las colas, salas y tiempos de rotación de esta
                  pantalla.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 pt-2">
                {linkCodes[detailScreen.id] && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                    Código de vinculación:{" "}
                    <strong className="font-mono text-base tracking-widest">
                      {linkCodes[detailScreen.id].code}
                    </strong>{" "}
                    <span className="text-xs text-sky-700">
                      (expira a las{" "}
                      {new Date(
                        linkCodes[detailScreen.id].expires_at,
                      ).toLocaleTimeString()}
                      )
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">
                      Nombre de la pantalla
                    </Label>
                    <Input
                      value={detailScreen.name}
                      onChange={(e) =>
                        updateLocalScreen(detailScreen.id, {
                          name: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">
                      Identificador interno
                    </Label>
                    <Input
                      value={detailScreen.code}
                      onChange={(e) =>
                        updateLocalScreen(detailScreen.id, {
                          code: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <SearchMultiSelect
                  label="Colas mostradas en esta TV"
                  helperText="Busca y añade qué colas de este establecimiento se mostrarán en el televisor."
                  placeholder="Buscar y añadir cola..."
                  emptyLabel="Este establecimiento aún no tiene colas ni agendas configuradas."
                  allSelectedLabel="Mostrando todas las colas del establecimiento"
                  options={queueOptions}
                  selectedIds={detailScreen.resource_ids}
                  onAdd={(id) =>
                    addItemToScreen(detailScreen, "resource_ids", id)
                  }
                  onRemove={(id) =>
                    removeItemFromScreen(detailScreen, "resource_ids", id)
                  }
                  onClear={() =>
                    updateLocalScreen(detailScreen.id, { resource_ids: [] })
                  }
                />

                {locationOptions.length > 0 && (
                  <SearchMultiSelect
                    label="Salas / Ubicaciones físicas"
                    placeholder="Buscar y añadir sala o consultorio..."
                    emptyLabel="Sin ubicaciones registradas."
                    allSelectedLabel="Todas las salas del establecimiento"
                    options={locationOptions}
                    selectedIds={detailScreen.location_ids}
                    onAdd={(id) =>
                      addItemToScreen(detailScreen, "location_ids", id)
                    }
                    onRemove={(id) =>
                      removeItemFromScreen(detailScreen, "location_ids", id)
                    }
                    onClear={() =>
                      updateLocalScreen(detailScreen.id, { location_ids: [] })
                    }
                  />
                )}

                {specialtyOptions.length > 0 && (
                  <SearchMultiSelect
                    label="Especialidades visibles"
                    placeholder="Buscar y añadir especialidad..."
                    emptyLabel="Sin especialidades configuradas."
                    allSelectedLabel="Todas las especialidades"
                    options={specialtyOptions}
                    selectedIds={detailScreen.specialty_ids}
                    onAdd={(id) =>
                      addItemToScreen(detailScreen, "specialty_ids", id)
                    }
                    onRemove={(id) =>
                      removeItemFromScreen(detailScreen, "specialty_ids", id)
                    }
                    onClear={() =>
                      updateLocalScreen(detailScreen.id, { specialty_ids: [] })
                    }
                  />
                )}

                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">
                      Paneles (1-4)
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={4}
                      value={detailScreen.panels}
                      onChange={(e) =>
                        updateLocalScreen(detailScreen.id, {
                          panels: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">
                      Rotación (seg)
                    </Label>
                    <Input
                      type="number"
                      min={5}
                      max={60}
                      value={detailScreen.rotation_s}
                      onChange={(e) =>
                        updateLocalScreen(detailScreen.id, {
                          rotation_s: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">
                      Próximos turnos
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      value={detailScreen.next_count}
                      onChange={(e) =>
                        updateLocalScreen(detailScreen.id, {
                          next_count: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">
                      Video espera (seg)
                    </Label>
                    <Input
                      type="number"
                      min={10}
                      max={120}
                      value={detailScreen.idle_video_s}
                      onChange={(e) =>
                        updateLocalScreen(detailScreen.id, {
                          idle_video_s: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-slate-100 pt-3">
                  <Label className="text-xs text-slate-600">
                    Plantilla de videos (Programación TV)
                  </Label>
                  <select
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
                    value={detailScreen.video_playlist_obj_id || ""}
                    onChange={(e) =>
                      updateLocalScreen(detailScreen.id, {
                        video_playlist_obj_id: e.target.value || null,
                      })
                    }
                  >
                    <option value="">
                      Por defecto de la sede (o todos los videos activos)
                    </option>
                    {playlists.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({pl.items.length} videos)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openLinkModal(detailScreen)}
                    >
                      Vincular TV
                    </Button>
                    {detailScreen.is_linked && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleRevoke(detailScreen.id)}
                      >
                        Desvincular
                      </Button>
                    )}
                  </div>
                  <Button
                    type="button"
                    className="bg-[#00a3ff] hover:bg-[#008fe6] text-white"
                    disabled={savingId === detailScreen.id}
                    onClick={() => void handleSaveScreen(detailScreen)}
                  >
                    {savingId === detailScreen.id
                      ? "Guardando..."
                      : "Guardar cambios"}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(linkingScreen)}
        onOpenChange={(open) => {
          if (!open) {
            setLinkingScreen(null);
            setPairingQr(false);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Vincular TV · {linkingScreen?.name} ({linkingScreen?.code})
            </DialogTitle>
            <DialogDescription>
              Elige cómo deseas vincular este televisor.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={linkMode === "qr" ? "primary" : "outline"}
              onClick={() => setLinkMode("qr")}
            >
              <Camera className="mr-2 size-4" />
              Escanear QR
            </Button>
            <Button
              type="button"
              variant={linkMode === "code" ? "primary" : "outline"}
              onClick={() => {
                setLinkMode("code");
                if (linkingScreen && !linkCodes[linkingScreen.id]) {
                  void handleGenerateCode(linkingScreen.id);
                }
              }}
            >
              <KeyRound className="mr-2 size-4" />
              Código XXX-XXX
            </Button>
          </div>

          {linkMode === "qr" ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-lg border bg-black">
                <Scanner
                  onScan={(result) => void handleQrScan(result)}
                  onError={() =>
                    toast.error(
                      "No se pudo acceder a la cámara. Usa el código manual.",
                    )
                  }
                  constraints={{ facingMode: "environment" }}
                />
              </div>
              <p className="text-center text-xs text-gray-500">
                {pairingQr
                  ? "Vinculando televisor..."
                  : "Apunta la cámara al QR que aparece en la pantalla del televisor."}
              </p>
            </div>
          ) : (
            <div className="space-y-4 py-2 text-center">
              {linkingScreen && linkCodes[linkingScreen.id] ? (
                <>
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-4">
                    <p className="text-xs text-sky-700">
                      Ingresa este código en la App TV
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold tracking-widest text-sky-950">
                      {linkCodes[linkingScreen.id].code}
                    </p>
                  </div>
                  <p className="text-xs text-gray-500">
                    Expira a las{" "}
                    {new Date(
                      linkCodes[linkingScreen.id].expires_at,
                    ).toLocaleTimeString()}
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-500">Generando código...</p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  linkingScreen && void handleGenerateCode(linkingScreen.id)
                }
              >
                Generar nuevo código
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal para editar plantilla de programación */}
      <Dialog
        open={Boolean(editingPlaylist)}
        onOpenChange={(open) => {
          if (!open) setEditingPlaylist(null);
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {editingPlaylist && (
            <>
              <DialogHeader>
                <DialogTitle>Editar plantilla de programación</DialogTitle>
                <DialogDescription>
                  Elige y ordena qué videos de la biblioteca se reproducen en
                  esta lista.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1">
                  <Label className="text-xs text-slate-600">Nombre</Label>
                  <Input
                    value={editingPlaylist.name}
                    onChange={(e) =>
                      setEditingPlaylist({
                        ...editingPlaylist,
                        name: e.target.value,
                      })
                    }
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingPlaylist.is_default}
                    onChange={(e) =>
                      setEditingPlaylist({
                        ...editingPlaylist,
                        is_default: e.target.checked,
                      })
                    }
                  />
                  Usar como plantilla por defecto de la sede
                </label>

                <div className="space-y-2">
                  <Label className="text-xs text-slate-600">
                    Videos incluidos ({editingPlaylist.video_ids.length})
                  </Label>
                  {videos.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Sube primero al menos un video en la biblioteca.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                      {editingPlaylist.video_ids.map((vid, idx) => {
                        const v = videos.find((x) => x.id === vid);
                        if (!v) return null;
                        return (
                          <div
                            key={vid}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                          >
                            <span className="truncate font-medium">
                              {idx + 1}. {v.title}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={idx === 0}
                                onClick={() => {
                                  const next = [...editingPlaylist.video_ids];
                                  [next[idx - 1], next[idx]] = [
                                    next[idx],
                                    next[idx - 1],
                                  ];
                                  setEditingPlaylist({
                                    ...editingPlaylist,
                                    video_ids: next,
                                  });
                                }}
                              >
                                <ChevronUp className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={
                                  idx === editingPlaylist.video_ids.length - 1
                                }
                                onClick={() => {
                                  const next = [...editingPlaylist.video_ids];
                                  [next[idx], next[idx + 1]] = [
                                    next[idx + 1],
                                    next[idx],
                                  ];
                                  setEditingPlaylist({
                                    ...editingPlaylist,
                                    video_ids: next,
                                  });
                                }}
                              >
                                <ChevronDown className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-red-600"
                                onClick={() =>
                                  setEditingPlaylist({
                                    ...editingPlaylist,
                                    video_ids: editingPlaylist.video_ids.filter(
                                      (id) => id !== vid,
                                    ),
                                  })
                                }
                              >
                                <X className="size-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                      {videos
                        .filter((v) => !editingPlaylist.video_ids.includes(v.id))
                        .map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-2 bg-slate-50/70 px-3 py-2 text-sm text-slate-600"
                          >
                            <span className="truncate">{v.title}</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setEditingPlaylist({
                                  ...editingPlaylist,
                                  video_ids: [
                                    ...editingPlaylist.video_ids,
                                    v.id,
                                  ],
                                })
                              }
                            >
                              <Plus className="mr-1 size-3.5" />
                              Agregar
                            </Button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditingPlaylist(null)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    disabled={savingPlaylist}
                    onClick={() => void handleSaveEditingPlaylist()}
                  >
                    {savingPlaylist ? "Guardando..." : "Guardar plantilla"}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
