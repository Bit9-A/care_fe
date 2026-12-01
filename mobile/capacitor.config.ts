import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Public-facing patient app. It talks to the same CARE API as the web frontend;
 * the URL lives in src/api.ts so the native build can point at the real server.
 */
const config: CapacitorConfig = {
  appId: "ve.gob.tachira.salud.pacientes",
  appName: "SPNS Pacientes",
  webDir: "dist",
  backgroundColor: "#03254c",
  server: { androidScheme: "https" },
};

export default config;
