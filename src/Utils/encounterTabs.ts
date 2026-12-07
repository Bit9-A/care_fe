import careConfig from "@careConfig";

/**
 * Pestañas del episodio clínico habilitadas por configuración.
 * Lista vacía = todas habilitadas.
 */
export const isEncounterTabEnabled = (tab: string) =>
  careConfig.enabledEncounterTabs.length === 0 ||
  careConfig.enabledEncounterTabs.includes(tab);

/** Filtra un mapa de pestañas dejando solo las habilitadas. */
export const filterEncounterTabs = <T extends Record<string, unknown>>(
  tabs: T,
): T =>
  (careConfig.enabledEncounterTabs.length === 0
    ? tabs
    : Object.fromEntries(
        Object.entries(tabs).filter(([key]) => isEncounterTabEnabled(key)),
      )) as T;
