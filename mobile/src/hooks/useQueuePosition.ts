import { useEffect, useRef, useState } from "react";

import { api, type Token } from "../api";

export interface QueueNotice {
  title: string;
  body: string;
  urgent?: boolean;
}

const POLL_MS = 30_000;

/**
 * Nivel 1 de notificaciones: sondea la posición del turno cada 30 s mientras
 * la app está visible y avisa cuando baja la cantidad de personas delante.
 */
export function useQueuePosition(
  patientId: string,
  onNotice: (notice: QueueNotice) => void,
): Token | null {
  const [token, setToken] = useState<Token | null>(() => api.token(patientId));
  const prevAhead = useRef<number | null>(token?.ahead ?? null);
  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const next = api.token(patientId);
      setToken(next);
      if (!next) {
        prevAhead.current = null;
        return;
      }

      if (prevAhead.current !== null && next.ahead < prevAhead.current) {
        if (next.ahead === 0) {
          navigator.vibrate?.(200);
          onNoticeRef.current({
            title: "Es su turno",
            body: `Turno ${next.number} · Acérquese al consultorio`,
            urgent: true,
          });
        } else {
          onNoticeRef.current({
            title: "Su turno se acerca",
            body: `Faltan ${next.ahead} ${next.ahead === 1 ? "persona" : "personas"} · Turno ${next.number}`,
          });
        }
      }
      prevAhead.current = next.ahead;
    };

    check();
    let timer = window.setInterval(check, POLL_MS);

    const handleVisibility = () => {
      window.clearInterval(timer);
      if (document.visibilityState === "visible") {
        check();
        timer = window.setInterval(check, POLL_MS);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [patientId]);

  return token;
}
