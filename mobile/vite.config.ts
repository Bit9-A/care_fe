import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // Mismo criterio que la TV: en producción los assets van relativos para que
  // el bundle OTA nunca los pida contra la raíz del servidor.
  base: process.env.VITE_BASE_PATH || (command === "build" ? "./" : "/"),
  plugins: [react()],
  server: { port: 5174, host: true },
}));
