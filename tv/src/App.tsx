import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  clearStoredCredentials,
  createQrPairingSession,
  enrollScreen,
  fetchScreenSnapshot,
  loadCachedSnapshot,
  loadFallbackUrl,
  loadStoredCredentials,
  logoutScreen,
  pollQrPairingSession,
  type QrPairingSession,
  saveFallbackUrl,
  saveStoredCredentials,
  sendHeartbeat,
  UnauthorizedDeviceError,
} from "./api";
import {
  announceTurnVoice,
  isAudioUnlocked,
  playCallChime,
  unlockAudio,
} from "./chime";
import { buildDemoSnapshot, DEMO_ACCESS_CODE, DEMO_CREDENTIALS } from "./demo";
import { getCachedVideoObjectUrl, syncPlaylistVideoCache } from "./videoCache";
import type { TvCredentials, TvSnapshot } from "./types";

const VIDEO_URL = (import.meta.env.VITE_VIDEO_URL as string | undefined) || "";

function formatClock(date: Date): string {
  return date.toLocaleTimeString("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatEnrollInput(value: string): string {
  const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (clean.length > 3) {
    return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  }
  return clean;
}

export function App() {
  const [creds, setCreds] = useState<TvCredentials | null>(() => loadStoredCredentials());
  const [codeInput, setCodeInput] = useState("");
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [qrSession, setQrSession] = useState<QrPairingSession | null>(null);

  const [snapshot, setSnapshot] = useState<TvSnapshot | null>(() => {
    const initial = loadStoredCredentials();
    return initial ? loadCachedSnapshot(initial.screen.code) : null;
  });
  const [connectionSource, setConnectionSource] = useState<
    "primary" | "lan" | "offline"
  >("primary");
  const [fallbackUrlInput, setFallbackUrlInput] = useState(() => loadFallbackUrl());
  const [fallbackSavedMsg, setFallbackSavedMsg] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [clock, setClock] = useState(() => new Date());
  const [isIdleVideo, setIsIdleVideo] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("sigmed_tv_sound") !== "false";
    } catch {
      return true;
    }
  });
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => isAudioUnlocked());
  const [recentCalls, setRecentCalls] = useState<
    Array<{
      id: string;
      specId: string;
      token: string;
      room: string;
      specialty: string;
      timeLabel: string;
    }>
  >([]);
  const [changedSpecId, setChangedSpecId] = useState<string | null>(null);
  const [videoIdx, setVideoIdx] = useState(0);
  const [cachedVideoSrc, setCachedVideoSrc] = useState<string | null>(null);

  const etagRef = useRef<string | null>(null);
  const lastCallIdRef = useRef<string | null>(null);
  const prevSpecCallsRef = useRef<Record<string, string> | null>(null);
  const changeZoomTimerRef = useRef<number | null>(null);
  const lastEventTsRef = useRef<number>(Date.now());
  const okPressCountRef = useRef<number>(0);
  const okTimerRef = useRef<number | null>(null);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const logoutBtnRef = useRef<HTMLButtonElement | null>(null);
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  // Reloj en pantalla
  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Desbloqueo automático de audio en la primera interacción (tap o control remoto)
  useEffect(() => {
    const tryUnlock = async () => {
      const ok = await unlockAudio();
      if (ok) {
        setAudioUnlocked(true);
      }
    };
    void tryUnlock();
    const onInteract = () => {
      void tryUnlock();
    };
    window.addEventListener("pointerdown", onInteract, { passive: true });
    window.addEventListener("keydown", onInteract, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onInteract);
      window.removeEventListener("keydown", onInteract);
    };
  }, []);

  // Secuencia oculta para cerrar sesión (Enter/OK x5 o Ctrl+Shift+A)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
        setShowAdminPanel((prev) => !prev);
        return;
      }
      if (e.key === "Enter" && creds) {
        okPressCountRef.current += 1;
        if (okTimerRef.current) window.clearTimeout(okTimerRef.current);
        okTimerRef.current = window.setTimeout(() => {
          okPressCountRef.current = 0;
        }, 2500);
        if (okPressCountRef.current >= 5) {
          okPressCountRef.current = 0;
          setShowAdminPanel(true);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [creds]);

  // Sesión QR automática cuando la TV está sin vincular
  useEffect(() => {
    if (creds) {
      setQrSession(null);
      return;
    }
    let active = true;
    let pollTimer: number | null = null;

    const startQr = async () => {
      try {
        const session = await createQrPairingSession();
        if (!active) return;
        setQrSession(session);

        pollTimer = window.setInterval(async () => {
          try {
            const st = await pollQrPairingSession(session);
            if (!active) return;
            if (st.status === "CLAIMED") {
              saveStoredCredentials(st.credentials);
              setCreds(st.credentials);
              setQrSession(null);
            } else if (st.status === "EXPIRED") {
              if (pollTimer) window.clearInterval(pollTimer);
              void startQr();
            }
          } catch {
            // Reintenta en el siguiente ciclo
          }
        }, 2000);
      } catch {
        // Si falla, el usuario aún puede usar el código manual
      }
    };

    void startQr();
    return () => {
      active = false;
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [creds]);

  // Navegación con control remoto TV dentro del modal
  useEffect(() => {
    if (!showAdminPanel) return;
    if (creds?.screen.has_pin && pinInputRef.current) {
      pinInputRef.current.focus();
    } else {
      closeBtnRef.current?.focus();
    }

    const onModalKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowAdminPanel(false);
        setLogoutError(null);
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        if (document.activeElement === pinInputRef.current) {
          closeBtnRef.current?.focus();
        } else if (document.activeElement === closeBtnRef.current) {
          logoutBtnRef.current?.focus();
        } else {
          closeBtnRef.current?.focus();
        }
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        if (document.activeElement === logoutBtnRef.current) {
          closeBtnRef.current?.focus();
        } else if (document.activeElement === closeBtnRef.current && creds?.screen.has_pin) {
          pinInputRef.current?.focus();
        } else {
          logoutBtnRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onModalKey);
    return () => window.removeEventListener("keydown", onModalKey);
  }, [showAdminPanel, creds?.screen.has_pin]);

  // Polling 2s con ETag + Heartbeat 30s
  const panelsCount = snapshot?.layout.panels ?? 4;
  const totalPages = Math.max(
    1,
    Math.ceil((snapshot?.specialties.length ?? 0) / panelsCount),
  );
  const rotationMs = (snapshot?.layout.rotation_s ?? 10) * 1000;
  const idleVideoMs = (snapshot?.layout.idle_video_s ?? 25) * 1000;
  const isPriority = snapshot?.state === "PRIORITY";
  const hasSnapshot = Boolean(snapshot);

  // Polling 2s con ETag + Heartbeat 30s (o ticks de Modo Demo si entró con ABC123)
  useEffect(() => {
    if (!creds) return;

    if (isDemoMode) {
      let tick = 0;
      const applyDemo = () => {
        const snap = buildDemoSnapshot(tick);
        setSnapshot(snap);
        const idx = snap.specialties.findIndex(
          (s) => s.id === snap.priority?.specialty_id,
        );
        if (idx >= 0) {
          setPageIndex(Math.floor(idx / (snap.layout.panels || 4)));
        }
        if (tick > 0) {
          playCallChime();
        }
        tick += 1;
      };
      applyDemo();
      const demoTimer = window.setInterval(applyDemo, 4000);
      return () => window.clearInterval(demoTimer);
    }

    let active = true;

    const poll = async () => {
      try {
        const res = await fetchScreenSnapshot(creds, etagRef.current);
        if (!active) return;
        setConnectionSource(res.source);

        if (res.status === 200) {
          etagRef.current = res.etag;
          setSnapshot(res.data);

          if (res.data.state === "PRIORITY") {
            setIsIdleVideo(false);
          }

          const announcedKeysInPoll = new Set<string>();
          const triggerCardZoom = (specId: string, idx: number, pCount: number) => {
            setPageIndex(Math.floor(idx / pCount));
            setChangedSpecId(specId);
            if (changeZoomTimerRef.current) {
              window.clearTimeout(changeZoomTimerRef.current);
            }
            changeZoomTimerRef.current = window.setTimeout(() => {
              setChangedSpecId(null);
            }, 10000);
          };

          const callId = res.data.priority?.call_id ?? null;
          if (callId && callId !== lastCallIdRef.current) {
            lastCallIdRef.current = callId;
            lastEventTsRef.current = Date.now();
            setIsIdleVideo(false);
            if (res.data.priority) {
              const p = res.data.priority;
              const matchedSpec = res.data.specialties.find(
                (s) => s.id === p.specialty_id || s.name === p.specialty,
              );
              const specKey = matchedSpec?.id || p.specialty_id || p.specialty;
              setRecentCalls((prev) => [
                {
                  id: p.call_id,
                  specId: specKey,
                  token: p.token,
                  room: p.room,
                  specialty: p.specialty,
                  timeLabel: formatClock(new Date()),
                },
                ...prev.filter(
                  (item) => item.specId !== specKey && item.id !== p.call_id,
                ),
              ].slice(0, 4));
            }
            const prioSpecId = res.data.priority?.specialty_id;
            if (prioSpecId) {
              const idx = res.data.specialties.findIndex((s) => s.id === prioSpecId);
              if (idx >= 0) {
                triggerCardZoom(prioSpecId, idx, res.data.layout.panels || 4);
              }
            }
            if (soundEnabled && res.data.priority) {
              const matchedSpec = res.data.specialties.find(
                (s) =>
                  s.id === res.data.priority?.specialty_id ||
                  s.name === res.data.priority?.specialty,
              );
              const dedupeKey = `${matchedSpec?.id || res.data.priority.specialty}:${res.data.priority.token}`;
              announcedKeysInPoll.add(dedupeKey);
              announceTurnVoice({
                token: res.data.priority.token,
                specialty: res.data.priority.specialty,
                room: res.data.priority.room,
                nextToken: matchedSpec?.next?.[0]?.token,
                withChime: true,
              });
            }
          }

          // Detectar cambios en todas las colas actualizadas (en orden, sin superponer voz)
          const nextMap: Record<string, string> = {};
          const prevMap = prevSpecCallsRef.current;
          const activeSpecIds = new Set<string>();
          const changedCards: Array<{
            idx: number;
            spec: (typeof res.data.specialties)[number];
          }> = [];
          res.data.specialties.forEach((s, idx) => {
            const sig = s.now_calling?.token
              ? `${s.now_calling.token}:${s.now_calling.status}`
              : "";
            nextMap[s.id] = sig;
            if (sig) activeSpecIds.add(s.id);
            if (prevMap !== null && sig && prevMap[s.id] !== sig) {
              const prevToken = (prevMap[s.id] || "").split(":")[0];
              if (
                s.now_calling &&
                (s.now_calling.token !== prevToken ||
                  s.now_calling.status === "LLAMADO")
              ) {
                changedCards.push({ idx, spec: s });
              }
            }
          });
          prevSpecCallsRef.current = nextMap;

          // Sincronizar "Últimos llamados" con el estado vivo del backend (elimina caché obsoleta)
          if (activeSpecIds.size === 0) {
            setRecentCalls([]);
          } else if (prevMap === null) {
            const seeded = res.data.specialties
              .filter((s) => Boolean(s.now_calling?.token))
              .slice(0, 4)
              .map((s) => ({
                id: `${s.id}-${s.now_calling!.token}`,
                specId: s.id,
                token: s.now_calling!.token,
                room: s.room,
                specialty: s.name,
                timeLabel: formatClock(new Date()),
              }));
            setRecentCalls(seeded);
          } else {
            setRecentCalls((prev) =>
              prev.filter((item) => activeSpecIds.has(item.specId)),
            );
          }

          for (const { idx, spec } of changedCards) {
            if (!spec.now_calling) continue;
            const tok = spec.now_calling.token;
            const dedupeKey = `${spec.id}:${tok}`;
            if (announcedKeysInPoll.has(dedupeKey)) continue;
            announcedKeysInPoll.add(dedupeKey);

            lastEventTsRef.current = Date.now();
            setIsIdleVideo(false);
            triggerCardZoom(spec.id, idx, res.data.layout.panels || 4);
            setRecentCalls((prev) => [
              {
                id: `${spec.id}-${tok}-${Date.now()}`,
                specId: spec.id,
                token: tok,
                room: spec.room,
                specialty: spec.name,
                timeLabel: formatClock(new Date()),
              },
              ...prev.filter((item) => item.specId !== spec.id),
            ].slice(0, 4));
            if (soundEnabled) {
              announceTurnVoice({
                token: tok,
                specialty: spec.name,
                room: spec.room,
                nextToken: spec.next?.[0]?.token,
                withChime: true,
              });
            }
          }
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof UnauthorizedDeviceError) {
          clearStoredCredentials();
          etagRef.current = null;
          prevSpecCallsRef.current = null;
          setRecentCalls([]);
          setSnapshot(null);
          setCreds(null);
        } else {
          setConnectionSource("offline");
        }
      }
    };

    void poll();
    const pollTimer = window.setInterval(() => void poll(), 2000);

    const hb = async () => {
      try {
        await sendHeartbeat(creds);
      } catch (err) {
        if (err instanceof UnauthorizedDeviceError) {
          clearStoredCredentials();
          setCreds(null);
        }
      }
    };
    void hb();
    const hbTimer = window.setInterval(() => void hb(), 30000);

    return () => {
      active = false;
      window.clearInterval(pollTimer);
      window.clearInterval(hbTimer);
    };
  }, [creds, isDemoMode]);

  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(0);
    }
  }, [pageIndex, totalPages]);

  // Rotación de páginas cada rotation_s (sin reiniciarse en cada poll 200)
  useEffect(() => {
    if (!hasSnapshot || isPriority || totalPages <= 1) return;
    const rot = window.setInterval(() => {
      setPageIndex((p) => (p + 1) % totalPages);
    }, rotationMs);
    return () => window.clearInterval(rot);
  }, [hasSnapshot, isPriority, totalPages, rotationMs]);

  useEffect(() => {
    if (!hasSnapshot || isPriority) return;
    const idleTimer = window.setInterval(() => {
      if (Date.now() - lastEventTsRef.current >= idleVideoMs) {
        setIsIdleVideo(true);
      }
    }, 2000);
    return () => window.clearInterval(idleTimer);
  }, [hasSnapshot, isPriority, idleVideoMs]);

  const visibleSpecialties = useMemo(() => {
    if (!snapshot) return [];
    const start = (pageIndex % totalPages) * panelsCount;
    return snapshot.specialties.slice(start, start + panelsCount);
  }, [snapshot, pageIndex, totalPages, panelsCount]);

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    setEnrollError(null);

    const normalized = codeInput.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (normalized === DEMO_ACCESS_CODE) {
      setIsDemoMode(true);
      setCreds(DEMO_CREDENTIALS);
      setCodeInput("");
      return;
    }

    setEnrolling(true);
    try {
      const result = await enrollScreen(codeInput);
      setIsDemoMode(false);
      saveStoredCredentials(result);
      setCreds(result);
      setCodeInput("");
    } catch (err) {
      setEnrollError(err instanceof Error ? err.message : "No se pudo vincular la pantalla");
    } finally {
      setEnrolling(false);
    }
  }

  async function handleLogout() {
    if (!creds) return;
    if (isDemoMode) {
      setIsDemoMode(false);
      setSnapshot(null);
      setCreds(null);
      setShowAdminPanel(false);
      return;
    }
    setLogoutError(null);
    try {
      await logoutScreen(creds, pinInput);
      clearStoredCredentials();
      etagRef.current = null;
      setSnapshot(null);
      setCreds(null);
      setPinInput("");
      setShowAdminPanel(false);
    } catch (err) {
      setLogoutError(err instanceof Error ? err.message : "PIN incorrecto");
    }
  }

  const priority = snapshot?.priority;
  const playlist = snapshot?.video.playlist ?? [];
  const currentPlaylistItem =
    playlist.length > 0 ? playlist[videoIdx % playlist.length] : null;
  const apiOrigin = (
    (import.meta.env.VITE_API_BASE_URL as string | undefined) || ""
  ).replace(/\/$/, "");
  const toAbsoluteVideoUrl = (rawUrl?: string) => {
    if (!rawUrl) return "";
    if (rawUrl.startsWith("http")) return rawUrl;
    return `${apiOrigin}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
  };
  const playlistUrls = (snapshot?.video.playlist ?? [])
    .map((item) => toAbsoluteVideoUrl(item.url))
    .filter(Boolean);
  const playlistUrlsKey = playlistUrls.join("|");

  useEffect(() => {
    if (playlistUrls.length === 0) return;
    void syncPlaylistVideoCache(playlistUrls);
  }, [playlistUrlsKey]);

  const resolvedVideoUrl = currentPlaylistItem?.url
    ? toAbsoluteVideoUrl(currentPlaylistItem.url)
    : VIDEO_URL ||
      (snapshot?.video.fallback
        ? `/${snapshot.video.fallback.replace(/^\//, "")}`
        : "");

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;
    if (!resolvedVideoUrl) {
      setCachedVideoSrc(null);
      return;
    }
    void getCachedVideoObjectUrl(resolvedVideoUrl).then((objUrl) => {
      if (!active) {
        if (objUrl) URL.revokeObjectURL(objUrl);
        return;
      }
      createdObjectUrl = objUrl;
      setCachedVideoSrc(objUrl);
    });
    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [resolvedVideoUrl]);

  if (!creds) {
    return (
      <main className="enroll-screen">
        <div className="enroll-card enroll-card--wide">
          <div className="enroll-header">
            <img
              className="enroll-logo"
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="SIGMED Táchira"
            />
            <h1>SIGMED Táchira · TV Citas</h1>
            <p>
              Vincula esta pantalla escaneando el código QR desde SIGMED o ingresando el código de 6 caracteres.
            </p>
          </div>

          <div className="enroll-methods">
            <div className="enroll-qr-box">
              <h2>Opción 1 · Escanear QR</h2>
              {qrSession ? (
                <div className="enroll-qr-frame">
                  <QRCodeSVG value={qrSession.qr_payload} size={185} level="M" />
                </div>
              ) : (
                <div className="enroll-qr-loading">Generando QR...</div>
              )}
              <p className="enroll-hint">
                En SIGMED ve a <strong>
                  <br />Gestión → App TV → Vincular TV → Escanear QR</strong>.
              </p>
            </div>

            <form className="enroll-code-box" onSubmit={handleEnroll}>
              <h2>Opción 2 · Ingresar código</h2>
              <input
                className="enroll-input"
                maxLength={7}
                value={codeInput}
                onChange={(e) => setCodeInput(formatEnrollInput(e.target.value))}
                placeholder="A7K-9M2"
                autoFocus
                required
              />
              <p className="enroll-hint">
                Vista previa rápida: ingresa <strong>ABC-123</strong>.
              </p>
              {enrollError && <div className="enroll-error">{enrollError}</div>}
              <button
                className="enroll-btn"
                type="submit"
                disabled={enrolling || codeInput.replace(/[^A-Z0-9]/g, "").length < 6}
              >
                {enrolling ? "Vinculando..." : "Vincular con código"}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const showProgramOverlay =
    isIdleVideo &&
    Boolean(resolvedVideoUrl) &&
    !isPriority &&
    changedSpecId === null;

  return (
    <>
      <div className={`tv-shell ${showProgramOverlay ? "tv-shell--dimmed" : ""}`}>
        {resolvedVideoUrl && showProgramOverlay && (
          <div
            className="tv-program-layer tv-program-layer--active"
            aria-hidden={false}
          >
            <video
              key={`${resolvedVideoUrl}-${videoIdx}`}
              className="tv-program-video"
              src={cachedVideoSrc || resolvedVideoUrl}
              autoPlay
              muted={!soundEnabled || !audioUnlocked}
              playsInline
              onEnded={() => {
                lastEventTsRef.current = Date.now();
                setIsIdleVideo(false);
                if (playlist.length > 1) {
                  setVideoIdx((prev) => (prev + 1) % playlist.length);
                }
              }}
              onError={() => {
                lastEventTsRef.current = Date.now();
                setIsIdleVideo(false);
                if (playlist.length > 1) {
                  setVideoIdx((prev) => (prev + 1) % playlist.length);
                }
              }}
            />
            <div className="tv-program-hud">
              <div className="tv-program-hud__left">
                <span className="tv-program-hud__badge">SIGMED TV</span>
                <span className="tv-program-hud__title">
                  {currentPlaylistItem?.title || "Programación institucional"}
                </span>
              </div>
              <div className="tv-program-hud__turns">
                {(snapshot?.specialties ?? [])
                  .filter((s) => s.now_calling)
                  .slice(0, 3)
                  .map((s) => (
                    <span key={s.id} className="tv-program-hud__turn-chip">
                      <strong>{s.now_calling!.token}</strong> · {s.name}
                    </span>
                  ))}
                <span className="tv-program-hud__clock">{formatClock(clock)}</span>
              </div>
            </div>
          </div>
        )}

        <header className="tv-header">
          <div className="tv-brand">
            <button
              type="button"
              className="tv-logo-btn"
              onClick={() => setShowAdminPanel(true)}
              title="Opciones de pantalla / Cerrar sesión"
              aria-label="Abrir opciones de pantalla SIGMED"
            >
              <img
                src={`${import.meta.env.BASE_URL}logo.png`}
                alt="SIGMED"
                className="tv-logo-img"
              />
            </button>
            <div>
              <div className="tv-brand__title">{creds.screen.facility_name}</div>
              <div className="tv-brand__sub">
                {snapshot?.screen.name || creds.screen.name} · Código {creds.screen.code}
              </div>
            </div>
          </div>
          <div className="tv-meta">
            <button
              type="button"
              className={`tv-sound-btn ${!soundEnabled ? "tv-sound-btn--muted" : audioUnlocked ? "tv-sound-btn--active" : ""}`}
              onClick={async () => {
                const nextEnabled = audioUnlocked ? !soundEnabled : true;
                setSoundEnabled(nextEnabled);
                try {
                  localStorage.setItem("sigmed_tv_sound", String(nextEnabled));
                } catch {
                  // Ignorar si localStorage falla
                }
                if (nextEnabled) {
                  const ok = await unlockAudio();
                  setAudioUnlocked(ok);
                  playCallChime();
                }
              }}
              title={
                !soundEnabled
                  ? "Sonido silenciado (clic para activar)"
                  : audioUnlocked
                    ? "Sonido activo (clic para silenciar)"
                    : "Clic para activar sonido de llamado"
              }
            >
              {!soundEnabled
                ? "🔇 Silencio"
                : audioUnlocked
                  ? "🔊 Sonido"
                  : "🔔 Activar audio"}
            </button>
            {totalPages > 1 && (
              <div className="tv-dots" aria-hidden="true">
                {Array.from({ length: totalPages }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`tv-dot ${idx === pageIndex % totalPages ? "tv-dot--active" : ""}`}
                  />
                ))}
              </div>
            )}
            <span className="tv-page-pill">
              Página {(pageIndex % totalPages) + 1} / {totalPages}
            </span>
            <span>{formatClock(clock)}</span>
          </div>
        </header>

        {(() => {
          const renderCard = (
            spec: (typeof visibleSpecialties)[number],
            variant: "featured" | "compact" | "normal",
          ) => {
            const isPriorityCard = Boolean(
              priority &&
                ((priority.specialty_id && priority.specialty_id === spec.id) ||
                  (priority.specialty === spec.name &&
                    spec.now_calling?.token === priority.token)),
            );
            const docDisplay =
              spec.now_calling?.id_display || spec.now_calling?.id_masked;
            const showDocDisplay = Boolean(docDisplay && docDisplay !== "---");
            const maxNext =
              variant === "compact" ? 1 : (snapshot?.layout.next_count ?? 5);
            const visibleNext = spec.next.slice(0, maxNext);
            const nextUp = visibleNext[0] ?? null;
            const queuedRest = variant === "compact" ? [] : visibleNext.slice(1);
            const nextUpDoc = nextUp
              ? nextUp.id_display || nextUp.id_masked
              : null;

            const roomParts = (spec.room || "").split(" · ");
            const cardSpecialty = roomParts.length > 1 ? roomParts[0] : "";
            const cardRoom =
              roomParts.length > 1 ? roomParts.slice(1).join(" · ") : spec.room;

            return (
              <section
                key={spec.id}
                className={`tv-card ${
                  variant === "featured"
                    ? "tv-card--featured"
                    : variant === "compact"
                      ? "tv-card--compact"
                      : ""
                } ${isPriorityCard ? "tv-card--priority" : ""}`}
              >
                <div className="tv-card__top">
                  <div>
                    {cardSpecialty && (
                      <div className="tv-card__spec-pill">{cardSpecialty}</div>
                    )}
                    <div className="tv-card__specialty">{spec.name}</div>
                    <div className="tv-card__room">
                      {cardRoom} ·{" "}
                      {spec.wait.ahead === 0
                        ? spec.queue_state === "NO_QUEUE"
                          ? "Sin consulta activa"
                          : "Sin espera"
                        : `${spec.wait.ahead} en espera (${spec.wait.range_min[0]}–${spec.wait.range_min[1]} min)`}
                    </div>
                  </div>
                  {!spec.now_calling && (
                    <span className="tv-status-badge tv-status-badge--idle">
                      {spec.queue_state === "NO_QUEUE"
                        ? "SIN CONSULTA"
                        : "EN ESPERA"}
                    </span>
                  )}
                </div>

                <div
                  className={`tv-card__now-box ${
                    spec.now_calling
                      ? spec.now_calling.status === "LLAMADO"
                        ? "tv-card__now-box--calling"
                        : "tv-card__now-box--consult"
                      : ""
                  }`}
                >
                  <div className="tv-card__section-label">
                    <span>TURNO ACTUAL</span>
                    {spec.now_calling && (
                      <span
                        className={`tv-status-badge ${
                          spec.now_calling.status === "EN_CONSULTA"
                            ? "tv-status-badge--consult"
                            : "tv-status-badge--calling"
                        }`}
                      >
                        {spec.now_calling.status === "LLAMADO"
                          ? "PASAR AHORA"
                          : "EN CONSULTA"}
                      </span>
                    )}
                  </div>
                  {spec.now_calling ? (
                    <div className="tv-card__main">
                      <div className="tv-card__token-group">
                        <div className="tv-card__token">
                          {spec.now_calling.token}
                        </div>
                      </div>
                      {showDocDisplay && (
                        <div className="tv-card__cedula">{docDisplay}</div>
                      )}
                    </div>
                  ) : (
                    <div className="tv-card__empty">
                      {spec.queue_state === "NO_QUEUE"
                        ? "Sin agenda abierta hoy"
                        : "Sin llamados en curso"}
                    </div>
                  )}
                </div>

                <div className="tv-airport-board">
                  {nextUp ? (
                    <div className="tv-next-spotlight">
                      <div className="tv-next-spotlight__left">
                        <span className="tv-next-spotlight__badge">
                          {variant === "compact"
                            ? "SIGUIENTE"
                            : "SIGUIENTE EN PASAR"}
                        </span>
                        <span className="tv-next-spotlight__token">
                          {nextUp.token}
                        </span>
                      </div>
                      <span className="tv-next-spotlight__cedula">
                        {nextUpDoc && nextUpDoc !== "---" ? nextUpDoc : "—"}
                      </span>
                    </div>
                  ) : (
                    <div className="tv-airport-empty">
                      Sin pacientes en espera
                    </div>
                  )}

                  {queuedRest.length > 0 && (
                    <>
                      <div className="tv-airport-header">
                        <span>EN ESPERA</span>
                        <span>CÉDULA</span>
                      </div>
                      <div className="tv-airport-list">
                        {queuedRest.map((n, idx) => {
                          const nextDoc = n.id_display || n.id_masked;
                          return (
                            <div
                              key={`${n.token}-${idx + 1}`}
                              className="tv-airport-row"
                            >
                              <span className="tv-airport-pos">
                                {idx + 2}.
                              </span>
                              <span className="tv-airport-token">{n.token}</span>
                              <span className="tv-airport-cedula">
                                {nextDoc && nextDoc !== "---" ? nextDoc : "—"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </section>
            );
          };

          if (visibleSpecialties.length === 0) {
            return (
              <main className="tv-grid tv-grid--1x1">
                <section
                  className="tv-card"
                  style={{
                    gridColumn: "1 / -1",
                    gridRow: "1 / -1",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <div className="tv-card__empty">
                    Sin consultas activas en este momento.
                  </div>
                </section>
              </main>
            );
          }

          const useSpotlightStage =
            changedSpecId !== null && visibleSpecialties.length > 1;

          if (useSpotlightStage) {
            const focusedIdx = Math.max(
              0,
              visibleSpecialties.findIndex((s) => s.id === changedSpecId),
            );
            const featuredSpec = visibleSpecialties[focusedIdx];
            const sideSpecs = visibleSpecialties.filter(
              (_, idx) => idx !== focusedIdx,
            );

            return (
              <main className="tv-stage">
                <div className="tv-stage__main">
                  {renderCard(featuredSpec, "featured")}
                </div>
                <aside className="tv-stage__side">
                  {sideSpecs.map((s) => renderCard(s, "compact"))}
                </aside>
              </main>
            );
          }

          return (
            <main
              className={`tv-grid ${
                snapshot?.layout.grid === "1x1"
                  ? "tv-grid--1x1"
                  : snapshot?.layout.grid === "2x1"
                    ? "tv-grid--2x1"
                    : "tv-grid--2x2"
              }`}
            >
              {visibleSpecialties.map((spec) => renderCard(spec, "normal"))}
            </main>
          );
        })()}

        {priority ? (
          <footer className="tv-banner tv-banner--priority">
            <div>
              <div className="tv-banner__label">Llamado actual</div>
              <div className="tv-banner__content">
                {(priority.id_display || priority.id_masked) &&
                  (priority.id_display || priority.id_masked) !== "---" && (
                    <>
                      <span>{priority.id_display || priority.id_masked}</span>
                      <span>·</span>
                    </>
                  )}
                <span>{priority.token}</span>
                <span>·</span>
                <span>PASAR AHORA</span>
                <span>·</span>
                <span>{priority.specialty}</span>
                <span>·</span>
                <span>{priority.room}</span>
              </div>
            </div>
          </footer>
        ) : (
          <footer className="tv-footer-bar">
            <div className="tv-footer-bar__calls">
              <span className="tv-footer-bar__label">Últimos llamados</span>
              {recentCalls.length > 0 ? (
                recentCalls.map((c, idx) => (
                  <span
                    key={c.id}
                    className={`tv-footer-call-chip ${
                      idx === 0 ? "tv-footer-call-chip--latest" : ""
                    }`}
                  >
                    <strong className="tv-footer-call-chip__token">
                      {c.token}
                    </strong>
                    <span className="tv-footer-call-chip__meta">
                      {c.specialty} · {c.room.split(" · ")[0]}
                    </span>
                    <span className="tv-footer-call-chip__time">
                      {c.timeLabel}
                    </span>
                  </span>
                ))
              ) : (
                <span className="tv-footer-bar__muted">
                  Espere su llamado en pantalla
                </span>
              )}
            </div>
            <span className="tv-footer-bar__notice">
              Confirme su asistencia desde la app SIGMED
            </span>
          </footer>
        )}

      </div>

      {showAdminPanel && (
        <div
          className="admin-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tv-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAdminPanel(false);
              setLogoutError(null);
            }
          }}
        >
          <div className="admin-modal__box">
            <div className="admin-modal__header">
              <img
                src={`${import.meta.env.BASE_URL}logo.png`}
                alt="SIGMED"
                className="admin-modal__logo"
              />
              <div>
                <h2 id="tv-modal-title">Opciones de pantalla</h2>
                <span className="admin-modal__sub">Control de vinculación SIGMED</span>
              </div>
            </div>

            <div className="admin-modal__info">
              <div className="admin-modal__row">
                <span className="admin-modal__label">Pantalla</span>
                <span className="admin-modal__value">
                  {creds.screen.code} · {creds.screen.name}
                </span>
              </div>
              <div className="admin-modal__row">
                <span className="admin-modal__label">Sede</span>
                <span className="admin-modal__value">{creds.screen.facility_name}</span>
              </div>
              <div className="admin-modal__row">
                <span className="admin-modal__label">Conexión</span>
                <span className="admin-modal__value">
                  {connectionSource === "primary"
                    ? "Servidor central (Online)"
                    : connectionSource === "lan"
                      ? "PC local (Modo LAN)"
                      : "Caché local (Sin conexión)"}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "12px" }}>
              <label style={{ fontSize: "12px", color: "#cbd5e1", fontWeight: 600 }}>
                IP / URL local de respaldo (PC Control de Citas)
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  className="enroll-input"
                  style={{ flex: 1, marginBottom: 0, textAlign: "left", letterSpacing: "normal", fontSize: "14px" }}
                  type="text"
                  placeholder="Ej. 192.168.1.50:8787"
                  value={fallbackUrlInput}
                  onChange={(e) => {
                    setFallbackUrlInput(e.target.value);
                    setFallbackSavedMsg(null);
                  }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    const saved = saveFallbackUrl(fallbackUrlInput);
                    setFallbackUrlInput(saved);
                    setFallbackSavedMsg(
                      saved ? `Respaldo LAN guardado: ${saved}` : "Respaldo LAN eliminado",
                    );
                  }}
                >
                  Guardar IP
                </button>
              </div>
              {fallbackSavedMsg && (
                <span style={{ fontSize: "12px", color: "#38bdf8" }}>{fallbackSavedMsg}</span>
              )}
            </div>

            {creds.screen.has_pin && (
              <input
                ref={pinInputRef}
                className="enroll-input"
                type="password"
                maxLength={6}
                placeholder="PIN de pantalla"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
              />
            )}
            {logoutError && <div className="enroll-error">{logoutError}</div>}

            <div className="admin-modal__actions">
              <button
                ref={closeBtnRef}
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShowAdminPanel(false);
                  setLogoutError(null);
                }}
              >
                Volver a la pantalla
              </button>
              <button
                ref={logoutBtnRef}
                type="button"
                className="btn-danger"
                onClick={() => void handleLogout()}
              >
                Cerrar sesión / Desvincular TV
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
