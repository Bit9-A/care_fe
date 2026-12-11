let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function isAudioUnlocked(): boolean {
  return Boolean(audioCtx && audioCtx.state === "running");
}

/**
 * Desbloquea Web Audio API tras una interacción del usuario (necesario en Smart TV / WebView).
 */
export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    // Reproducir un buffer silencioso de 1 sample para asegurar desbloqueo en WebView
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return ctx.state === "running";
  } catch {
    return false;
  }
}

/** Campanilla clara de 3 tonos estilo sala de espera usando Web Audio API. */
export function playCallChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.22 }, // D5
      { freq: 739.99, start: 0.16, dur: 0.24 }, // F#5
      { freq: 880.0, start: 0.34, dur: 0.55 }, // A5
    ];

    for (const note of notes) {
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const gain = ctx.createGain();

      oscMain.type = "sine";
      oscMain.frequency.setValueAtTime(note.freq, now + note.start);

      oscHarm.type = "triangle";
      oscHarm.frequency.setValueAtTime(note.freq * 2, now + note.start);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.18, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.32, now + note.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      oscMain.connect(gain);
      oscHarm.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(ctx.destination);

      oscMain.start(now + note.start);
      oscHarm.start(now + note.start);
      oscMain.stop(now + note.start + note.dur + 0.03);
      oscHarm.stop(now + note.start + note.dur + 0.03);
    }
  } catch {
    // Algunos navegadores bloquean audio sin interacción previa
  }
}

function formatTokenForSpeech(token: string): string {
  const match = token.trim().match(/^([A-Za-z]+)-?0*(\d+)$/);
  if (match) {
    return `${match[1]} ${match[2]}`;
  }
  return token.replace(/-/g, " ");
}

export interface TurnAnnouncementParams {
  token: string;
  specialty?: string;
  room?: string;
  nextToken?: string;
  withChime?: boolean;
}

const announcementQueue: TurnAnnouncementParams[] = [];
let isProcessingQueue = false;

function speakMessageOnce(message: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      const nativeTts = (
        window as unknown as {
          SigmedTvTts?: { speak?: (text: string) => void };
        }
      ).SigmedTvTts;
      if (nativeTts?.speak) {
        nativeTts.speak(message);
        const estimatedMs = Math.max(2200, Math.min(8000, message.length * 75));
        window.setTimeout(resolve, estimatedMs);
        return;
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const synth = window.speechSynthesis;
        const voices = synth.getVoices();
        const spanishVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith("es")) ||
          voices[0];

        if (voices.length > 0 || !import.meta.env.DEV) {
          const utterance = new SpeechSynthesisUtterance(message);
          if (spanishVoice) {
            utterance.voice = spanishVoice;
            utterance.lang = spanishVoice.lang;
          } else {
            utterance.lang = "es-ES";
          }
          utterance.rate = 0.95;
          utterance.pitch = 1;
          utterance.volume = 1;
          let settled = false;
          const finish = () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          utterance.onend = finish;
          utterance.onerror = finish;
          window.setTimeout(finish, 9000);
          synth.speak(utterance);
          return;
        }
      }

      if (import.meta.env.DEV) {
        const audio = new Audio(
          `/__dev-tts?text=${encodeURIComponent(message)}`,
        );
        let settled = false;
        const finish = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        audio.onended = finish;
        audio.onerror = finish;
        window.setTimeout(finish, 10000);
        void audio.play().catch(finish);
        return;
      }
      resolve();
    } catch {
      resolve();
    }
  });
}

async function processAnnouncementQueue(): Promise<void> {
  if (isProcessingQueue) return;
  isProcessingQueue = true;
  try {
    while (announcementQueue.length > 0) {
      const item = announcementQueue.shift()!;
      if (item.withChime !== false) {
        playCallChime();
        await new Promise((r) => window.setTimeout(r, 700));
      }
      const parts = [`Turno ${formatTokenForSpeech(item.token)}`];
      if (item.room) {
        parts.push(`pasar a ${item.room}`);
      } else if (item.specialty) {
        parts.push(`pasar a ${item.specialty}`);
      }
      if (item.nextToken) {
        parts.push(`Siguiente en pasar: ${formatTokenForSpeech(item.nextToken)}`);
      }
      await speakMessageOnce(parts.join(". "));
      await new Promise((r) => window.setTimeout(r, 250));
    }
  } finally {
    isProcessingQueue = false;
  }
}

/** Encola un anuncio por voz en orden estricto (nunca se superpone). */
export function announceTurnVoice(params: TurnAnnouncementParams): void {
  announcementQueue.push(params);
  void processAnnouncementQueue();
}
