import careConfig from "@careConfig";
import { useTranslation } from "react-i18next";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { NavMain } from "@/components/ui/sidebar/nav-main";

import useCurrentLocation from "@/pages/Facility/locations/utils/useCurrentLocation";
import useCurrentFacility from "@/pages/Facility/utils/useCurrentFacility";
import { CalendarIcon, Logs } from "lucide-react";

export function LocationNav() {
  const { t } = useTranslation();

  const { facilityId } = useCurrentFacility();
  const { locationId } = useCurrentLocation();

  const baseUrl = `/facility/${facilityId}/locations/${locationId}`;
  const isFreePublic = careConfig.inventory.freePublicHealth;

  return (
    <NavMain
      links={[
        {
          name: t("beds"),
          url: `${baseUrl}/beds`,
          icon: <CareIcon icon="l-bed" />,
        },
        {
          name: t("laboratory"),
          url: `${baseUrl}/laboratory`,
          icon: <CareIcon icon="l-microscope" />,
          children: [
            {
              name: t("service_requests"),
              url: `${baseUrl}/service_requests`,
            },
          ],
        },
        {
          name: t("pharmacy"),
          url: `${baseUrl}/pharmacy`,
          icon: <CareIcon icon="l-medical-drip" />,
          children: [
            {
              name: isFreePublic
                ? "Récipes pendientes"
                : t("prescription_queue"),
              url: `${baseUrl}/medication_requests`,
            },
            {
              name: isFreePublic
                ? "℞ Entregar a paciente"
                : "℞ " + t("dispense"),
              url: `${baseUrl}/medication_dispense`,
            },
            {
              name: isFreePublic ? "Devoluciones" : t("medication_return"),
              url: `${baseUrl}/medication_return`,
            },
          ],
        },
        {
          name: t("inventory"),
          url: `${baseUrl}/inventory/summary`,
          icon: <CareIcon icon="l-shop" />,
          children: isFreePublic
            ? [
                {
                  name: "Existencias",
                  url: `${baseUrl}/inventory/summary`,
                },
                {
                  header: "Dotación externa (MPPS / SEFAR)",
                  name: "Recibir dotación / Ingresar lotes",
                  url: `${baseUrl}/inventory/external/deliveries/incoming`,
                },
                {
                  name: "Solicitudes de dotación",
                  url: `${baseUrl}/inventory/external/orders/outgoing`,
                },
                {
                  header: "Traslados internos",
                  name: "Recibir de otro almacén",
                  url: `${baseUrl}/inventory/internal/receive/`,
                },
                {
                  name: "Despachar a otra área",
                  url: `${baseUrl}/inventory/internal/dispatch/`,
                },
                {
                  header: "Control Sanitario MPPS",
                  name: "Libro de Psicotrópicos",
                  url: `${baseUrl}/inventory/controlled_ledger`,
                },
              ]
            : [
                {
                  name: t("items"),
                  url: `${baseUrl}/inventory/summary`,
                },
                {
                  header: t("internal_transfers"),
                  name: t("to_receive"),
                  url: `${baseUrl}/inventory/internal/receive/`,
                },
                {
                  name: t("to_dispatch"),
                  url: `${baseUrl}/inventory/internal/dispatch/`,
                },
                {
                  header: t("external_supply"),
                  name: t("purchase_orders"),
                  url: `${baseUrl}/inventory/external/orders/outgoing`,
                },
                {
                  name: t("purchase_deliveries"),
                  url: `${baseUrl}/inventory/external/deliveries/incoming`,
                },
                {
                  name: "Libro de Psicotrópicos (MPPS)",
                  url: `${baseUrl}/inventory/controlled_ledger`,
                },
              ],
        },
        {
          name: t("schedule"),
          url: `${baseUrl}/schedule`,
          icon: <CalendarIcon />,
        },
        {
          name: t("appointments"),
          url: `${baseUrl}/appointments`,
          icon: <CareIcon icon="d-calendar" />,
        },
        {
          name: t("queues"),
          url: `${baseUrl}/queues`,
          icon: <Logs />,
        },
      ]}
    />
  );
}
