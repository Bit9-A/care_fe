import { useEffect, useRef, useState } from "react";

import { api, type Token } from "../api";

export interface QueueNotice {
  title: string;
  body: string;
  urgent?: boolean;
}

const POLL_MS = 6_000;

/**
 * Nivel 1 de notificaciones: sondea la posición del turno cada 6 s mientras
 * la app está visible y avisa cuando baja la cantidad de personas delante
 * o cuando el turno pasa a estado llamado.
 */
export function useQueuePosition(
  patientId: string,
  onNotice: (notice: QueueNotice) => void,
): Token | null {
  const [token, setToken] = useState<Token | null>(null);
  const prevAhead = useRef<number | null>(null);
  const prevStatus = useRef<Token["status"] | null>(null);
  const prevTokenNumber = useRef<number | null>(null);
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;

  useEffect(() => {
    let active = true;

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await api.token(patientId);
        if (!active) return;
        setToken(next);
        if (!next) {
          prevAhead.current = null;
          prevStatus.current = null;
          prevTokenNumber.current = null;
          return;
        }

        const justAssigned =
          next.number !== prevTokenNumber.current &&
          next.status !== "called";
        const justCalled =
          next.status === "called" && prevStatus.current !== "called";
        const movedCloser =
          prevAhead.current !== null && next.ahead < prevAhead.current;

        if (justCalled || (movedCloser && next.ahead === 0)) {
          navigator.vibrate?.([200, 100, 200]);
          onNoticeRef.current({
            title: "¡Es su turno!",
            body: `Turno ${next.number} · Acérquese al consultorio ahora`,
            urgent: true,
          });
        } else if (justAssigned) {
          navigator.vibrate?.([120]);
          onNoticeRef.current({
            title: `Turno asignado · ${next.number}`,
            body:
              next.ahead === 0
                ? "Ya está en sala de espera. Prepárese para ser llamado."
                : `Ya está en fila (${next.ahead} ${next.ahead === 1 ? "persona" : "personas"} delante).`,
          });
        } else if (movedCloser) {
          onNoticeRef.current({
            title: "Su turno se acerca",
            body: `Faltan ${next.ahead} ${next.ahead === 1 ? "persona" : "personas"} · Turno ${next.number}`,
          });
        }
        prevAhead.current = next.ahead;
        prevStatus.current = next.status;
        prevTokenNumber.current = next.number;
      } catch {
        // Ignore transient network errors during background polling.
      }
    };

    void check();
    let timer = window.setInterval(() => void check(), POLL_MS);

    const handleVisibility = () => {
      window.clearInterval(timer);
      if (document.visibilityState === "visible") {
        void check();
        timer = window.setInterval(() => void check(), POLL_MS);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [patientId]);

  return token;
}
