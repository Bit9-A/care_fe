import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Public-facing patient app. It talks to the CARE API configured via
 * VITE_API_URL in .env.
 */
const config: CapacitorConfig = {
  appId: "ve.gob.tachira.salud.pacientes",
  appName: "SPNS Pacientes",
  webDir: "dist",
  backgroundColor: "#03254c",
  server: {
    androidScheme: "https",
    cleartext: true,
  },
};

export default config;
