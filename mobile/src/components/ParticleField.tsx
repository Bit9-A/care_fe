import { useEffect, useRef } from "react";

type Dot = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
  twinkle: number;
  accent: boolean;
};

const ACCENT = "56, 189, 248";
const BASE = "255, 255, 255";

function createDot(width: number, height: number): Dot {
  const angle = Math.random() * Math.PI * 2;
  const speed = 6 + Math.random() * 16; // px per second
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r: 0.8 + Math.random() * 2.0,
    alpha: 0.22 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
    twinkle: 0.4 + Math.random() * 0.9,
    accent: Math.random() < 0.22,
  };
}

/**
 * Slow field of drifting dots used as the login backdrop.
 * Pure canvas 2D: no dependencies, pauses when the tab is hidden and
 * renders a static frame when the user prefers reduced motion.
 */
export default function ParticleField({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dots: Dot[] = [];
    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTime = 0;
    let elapsed = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const target = Math.round((width * height) / 6500);
      const count = Math.min(180, Math.max(48, target));
      dots = Array.from({ length: count }, () => createDot(width, height));
    };

    const paint = (dt: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      for (const dot of dots) {
        if (animate) {
          dot.x += (dot.vx * dt) / 1000;
          dot.y += (dot.vy * dt) / 1000;
          if (dot.x < -8) dot.x = width + 8;
          if (dot.x > width + 8) dot.x = -8;
          if (dot.y < -8) dot.y = height + 8;
          if (dot.y > height + 8) dot.y = -8;
        }
        const pulse = animate
          ? 0.7 + 0.3 * Math.sin(dot.phase + elapsed * dot.twinkle)
          : 0.85;
        if (dot.accent) {
          ctx.beginPath();
          ctx.fillStyle = `rgba(${ACCENT}, ${(dot.alpha * pulse * 0.12).toFixed(3)})`;
          ctx.arc(dot.x, dot.y, dot.r * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.fillStyle = `rgba(${dot.accent ? ACCENT : BASE}, ${(dot.alpha * pulse).toFixed(3)})`;
        ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const frame = (time: number) => {
      if (!lastTime) lastTime = time;
      const dt = Math.min(time - lastTime, 64);
      lastTime = time;
      elapsed += dt / 1000;
      paint(dt, true);
      rafId = window.requestAnimationFrame(frame);
    };

    const start = () => {
      window.cancelAnimationFrame(rafId);
      if (motionQuery.matches) {
        paint(0, false);
        return;
      }
      lastTime = 0;
      rafId = window.requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
      } else {
        start();
      }
    };

    resize();
    start();

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener?.("change", start);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener?.("change", start);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
