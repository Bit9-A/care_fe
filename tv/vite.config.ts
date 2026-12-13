import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // En producción los assets se resuelven relativos al index.html: así el
  // bundle funciona dentro de Capacitor, en un OTA y en cualquier subcamino
  // sin pedir /assets a la raíz del servidor.
  base: process.env.VITE_BASE_PATH || (command === "build" ? "./" : "/"),
  plugins: [react()],
  server: {
    port: 5176,
    host: true,
    proxy: {
      "/api": {
        target: process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:9000",
        changeOrigin: true,
      },
    },
  },
}));
