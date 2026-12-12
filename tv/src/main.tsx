import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initOtaUpdater } from "./otaUpdater";
import "./styles.css";

void initOtaUpdater();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
