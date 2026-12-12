import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import { initOtaUpdater } from "./otaUpdater";
import "./styles.css";

const otaTarget =
  import.meta.env.VITE_APP_TARGET === "kiosk" ? "totem" : "mobile";
void initOtaUpdater(otaTarget);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
