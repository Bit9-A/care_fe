import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ve.gob.tachira.salud.tv",
  appName: "SIGMED TV",
  webDir: "dist",
  backgroundColor: "#03254c",
  server: {
    androidScheme: "https",
    cleartext: true,
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: false,
    },
  },
};

export default config;
