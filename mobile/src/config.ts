/**
 * Where the app points. In the native build this is the hospital's public
 * server; in development it is the local backend.
 */
export const API_BASE =
  import.meta.env.VITE_API_URL ?? "http://127.0.0.1:9000/api/v1";

/**
 * MVP: the deployment's catalogue. The OTP API can list slots for a resource,
 * but it does not expose a public list of facilities or practitioners yet, so
 * this ships with the network's data. When the plugin endpoint exists, replace
 * this object with a fetch and keep the same shape.
 */
export const NETWORK = {
  facilities: [
    {
      id: "20f913cc-18fe-4a24-9bcb-6bd51878df03",
      name: "Fundahosta",
      address: "Calle 5, Sector Centro, Táriba, Táchira",
    },
  ],
  practitioners: [
    {
      // The OTP slots endpoint expects the practitioner's *user* id.
      id: "531363ce-c521-47a1-93e5-fefbd68eaaa3",
      name: "Dra. María Fernanda Rondón",
      specialty: "Medicina General",
      facilityId: "20f913cc-18fe-4a24-9bcb-6bd51878df03",
    },
  ],
} as const;
