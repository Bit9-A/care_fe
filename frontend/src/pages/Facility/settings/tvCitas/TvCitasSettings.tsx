import careConfig from "@careConfig";
import { IDetectedBarcode, Scanner } from "@yudiel/react-qr-scanner";
import { Camera, KeyRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
  const [linkMode, setLinkMode] = useState<"qr" | "code">("qr");
  const [pairingQr, setPairingQr] = useState(false);

  // Crear nueva pantalla TV
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newResourceIds, setNewResourceIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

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
  }, [loadData]);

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
      toast.error("No se pudo crear la pantalla (verifica que el código no exista)");
    } finally {
      setCreating(false);
    }
  }

  function updateLocalScreen(id: string, patch: Partial<TvScreenItem>) {
    setScreens((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  }

  function toggleSelection(
    screen: TvScreenItem,
    field: "specialty_ids" | "location_ids" | "resource_ids",
    itemId: string,
  ) {
    const current = screen[field] || [];
    const exists = current.includes(itemId);
    const updated = exists
      ? current.filter((id) => id !== itemId)
      : [...current, itemId];
    updateLocalScreen(screen.id, { [field]: updated });
  }

  function toggleNewResource(resId: string) {
    setNewResourceIds((prev) =>
      prev.includes(resId) ? prev.filter((id) => id !== resId) : [...prev, resId],
    );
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
            specialty_ids: screen.specialty_ids,
            location_ids: screen.location_ids,
            resource_ids: screen.resource_ids,
          }),
        },
      );
      if (res.data) {
        updateLocalScreen(screen.id, res.data);
        toast.success(`Pantalla "${screen.name}" actualizada en tiempo real`);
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
    setPairingQr(false);
  }

  async function handleQrScan(detected: IDetectedBarcode[]) {
    if (!linkingScreen || pairingQr || detected.length === 0) return;
    const rawValue = detected[0]?.rawValue?.trim();
    if (!rawValue) return;

    setPairingQr(true);
    try {
      const res = await tvApiRequest<TvScreenItem>(
        `/api/tv_signage/v1/admin/tv-citas/screens/${linkingScreen.id}/pair-qr/`,
        {
          method: "POST",
          body: JSON.stringify({ qr_payload: rawValue }),
        },
      );
      if (res.data) {
        updateLocalScreen(linkingScreen.id, res.data);
      } else {
        updateLocalScreen(linkingScreen.id, { is_linked: true });
      }
      toast.success(`TV "${linkingScreen.name}" vinculada con QR`);
      setLinkingScreen(null);
    } catch {
      toast.error("QR inválido o expirado. Intenta de nuevo.");
      setPairingQr(false);
    }
  }

  return (
    <Page title="App TV — Pantallas de sala de espera">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Agregar nueva pantalla TV</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateScreen}
              className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end"
            >
              <div className="space-y-2">
                <Label htmlFor="tv-new-name" className="block leading-snug">
                  Nombre de la sala / TV
                </Label>
                <Input
                  id="tv-new-name"
                  placeholder="Ej. Sala Pediatría"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tv-new-code" className="block leading-snug">
                  Código de pantalla
                </Label>
                <Input
                  id="tv-new-code"
                  placeholder="Ej. 5102"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={creating} className="w-full sm:w-auto">
                {creating ? "Creando..." : "Crear pantalla TV"}
              </Button>
              {resources.length > 0 && (
                <div className="sm:col-span-3 space-y-2 border-t pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="block">
                      Colas del establecimiento a mostrar en esta TV{" "}
                      <span className="font-normal text-gray-500">
                        (si no seleccionas ninguna, muestra todas)
                      </span>
                    </Label>
                    {newResourceIds.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setNewResourceIds([])}
                      >
                        Limpiar ({newResourceIds.length})
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {resources.map((res) => {
                      const checked = newResourceIds.includes(res.id);
                      return (
                        <label
                          key={res.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                            checked
                              ? "border-sky-500 bg-sky-50 font-medium text-sky-900"
                              : "border-gray-200 bg-white text-gray-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleNewResource(res.id)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate">{res.name}</p>
                            <p className="truncate text-xs text-gray-500">
                              {res.queue_names?.length
                                ? `Colas: ${res.queue_names.join(", ")}`
                                : res.location_name || res.resource_type}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        {loading ? (
          <p className="text-sm text-gray-500">Cargando pantallas...</p>
        ) : screens.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-gray-500">
              No hay pantallas TV configuradas en este establecimiento todavía.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {screens.map((screen) => {
              const generated = linkCodes[screen.id];
              return (
                <Card key={screen.id}>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">
                        {screen.name}{" "}
                        <span className="text-sm font-normal text-gray-500">
                          (Código: {screen.code})
                        </span>
                      </CardTitle>
                      <div className="mt-1 flex flex-wrap gap-2">
                        <Badge variant={screen.is_linked ? "primary" : "secondary"}>
                          {screen.is_linked ? "Vinculada" : "Sin vincular"}
                        </Badge>
                        {screen.last_heartbeat_at && (
                          <span className="text-xs text-gray-500">
                            Último latido:{" "}
                            {new Date(screen.last_heartbeat_at).toLocaleString("es-VE")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => openLinkModal(screen)}
                      >
                        Vincular TV
                      </Button>
                      {screen.is_linked && (
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => void handleRevoke(screen.id)}
                        >
                          Desvincular
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {generated && (
                      <div className="rounded-lg border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900">
                        Código de vinculación para ingresar en la TV:{" "}
                        <strong className="ml-1 font-mono text-lg tracking-widest">
                          {generated.code}
                        </strong>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                      <div className="space-y-2">
                        <Label className="block leading-snug">Nombre</Label>
                        <Input
                          value={screen.name}
                          onChange={(e) =>
                            updateLocalScreen(screen.id, { name: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="block leading-snug">Paneles por página</Label>
                        <Input
                          type="number"
                          min={1}
                          max={4}
                          value={screen.panels}
                          onChange={(e) =>
                            updateLocalScreen(screen.id, {
                              panels: Number(e.target.value),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="block leading-snug">Rotación (seg)</Label>
                        <Input
                          type="number"
                          min={3}
                          max={60}
                          value={screen.rotation_s}
                          onChange={(e) =>
                            updateLocalScreen(screen.id, {
                              rotation_s: Number(e.target.value),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="block leading-snug">Próximos turnos</Label>
                        <Input
                          type="number"
                          min={1}
                          max={10}
                          value={screen.next_count}
                          onChange={(e) =>
                            updateLocalScreen(screen.id, {
                              next_count: Number(e.target.value),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="block leading-snug">Video inactivo (seg)</Label>
                        <Input
                          type="number"
                          min={10}
                          max={300}
                          value={screen.idle_video_s}
                          onChange={(e) =>
                            updateLocalScreen(screen.id, {
                              idle_video_s: Number(e.target.value),
                            })
                          }
                        />
                      </div>
                    </div>

                    {locations.length > 0 && (
                      <div>
                        <Label className="mb-2 block">
                          Salas / Ubicaciones visibles en esta TV{" "}
                          <span className="font-normal text-gray-500">
                            (opcional: filtra por consultorio o sala física)
                          </span>
                        </Label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          {locations.map((loc) => {
                            const checked = screen.location_ids.includes(loc.id);
                            return (
                              <label
                                key={loc.id}
                                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                                  checked
                                    ? "border-sky-500 bg-sky-50 font-medium text-sky-900"
                                    : "border-gray-200 bg-white text-gray-700"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleSelection(screen, "location_ids", loc.id)
                                  }
                                />
                                <span className="truncate">{loc.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <Label className="block">
                          Colas del establecimiento visibles en esta TV{" "}
                          <span className="font-normal text-gray-500">
                            (si no seleccionas ninguna, muestra todas las colas del establecimiento)
                          </span>
                        </Label>
                        {screen.resource_ids.length > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              updateLocalScreen(screen.id, { resource_ids: [] })
                            }
                          >
                            Mostrar todas ({screen.resource_ids.length} seleccionadas)
                          </Button>
                        )}
                      </div>
                      {resources.length === 0 ? (
                        <p className="text-xs text-gray-500">
                          Este establecimiento todavía no tiene colas ni agendas configuradas.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {resources.map((res) => {
                            const checked = screen.resource_ids.includes(res.id);
                            return (
                              <label
                                key={res.id}
                                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                                  checked
                                    ? "border-sky-500 bg-sky-50 font-medium text-sky-900"
                                    : "border-gray-200 bg-white text-gray-700"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleSelection(screen, "resource_ids", res.id)
                                  }
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate">{res.name}</p>
                                  <p className="truncate text-xs text-gray-500">
                                    {res.queue_names?.length
                                      ? `Colas: ${res.queue_names.join(", ")}`
                                      : res.location_name || res.resource_type}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {specialties.length > 0 && (
                      <div>
                        <Label className="mb-2 block">
                          Especialidades visibles en esta TV
                        </Label>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                          {specialties.map((spec) => {
                            const checked = screen.specialty_ids.includes(spec.id);
                            return (
                              <label
                                key={spec.id}
                                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                                  checked
                                    ? "border-sky-500 bg-sky-50 font-medium text-sky-900"
                                    : "border-gray-200 bg-white text-gray-700"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleSelection(screen, "specialty_ids", spec.id)
                                  }
                                />
                                <span>
                                  {spec.shorthand} · {spec.name}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="button"
                        disabled={savingId === screen.id}
                        onClick={() => void handleSaveScreen(screen)}
                      >
                        {savingId === screen.id
                          ? "Guardando..."
                          : "Guardar cambios en TV"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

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
                    toast.error("No se pudo acceder a la cámara del dispositivo")
                  }
                />
              </div>
              <p className="text-center text-xs text-gray-500">
                {pairingQr
                  ? "Vinculando pantalla..."
                  : "Apunta la cámara al código QR que muestra el televisor."}
              </p>
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border bg-gray-50 p-4 text-center">
              {linkingScreen && linkCodes[linkingScreen.id] ? (
                <>
                  <p className="text-sm text-gray-600">
                    Escribe este código en el televisor:
                  </p>
                  <div className="font-mono text-3xl font-bold tracking-widest text-sky-700">
                    {linkCodes[linkingScreen.id].code}
                  </div>
                </>
              ) : (
                <p className="text-sm text-gray-500">Generando código...</p>
              )}
              {linkingScreen && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleGenerateCode(linkingScreen.id)}
                >
                  Generar nuevo código
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
