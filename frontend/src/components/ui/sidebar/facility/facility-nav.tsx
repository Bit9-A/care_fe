import { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import {
  Boxes,
  CalendarDays,
  LayoutDashboard,
  ListOrdered,
  Receipt,
  Settings2,
  Stethoscope,
  Tv,
  Users,
  UsersRound,
} from "lucide-react";

import { NavigationLink, NavMain } from "@/components/ui/sidebar/nav-main";

import { useCareApps } from "@/hooks/useCareApps";

import { getPermissions } from "@/common/Permissions";

import { usePermissions } from "@/context/PermissionContext";
import useCurrentFacility from "@/pages/Facility/utils/useCurrentFacility";
import { FacilityBareMinimum } from "@/types/facility/facility";
import careConfig from "@careConfig";

interface FacilityNavProps {
  selectedFacility: FacilityBareMinimum | null;
}

function generateFacilityLinks(
  selectedFacility: FacilityBareMinimum | null,
  t: TFunction,
  permissions: {
    canViewAppointments: boolean;
    canListEncounters: boolean;
    canWriteAppointment: boolean;
    canCreateEncounter: boolean;
    canReadEncounter: boolean;
    canListTokenCategories: boolean;
    canWriteTokenCategory: boolean;
    canReadPatientIdentifierConfig: boolean;
    canListTemplate: boolean;
    canUpdateFacility: boolean;
    canManageFacilityOrganization: boolean;
    canManageFacilityOrganizationUsers: boolean;
    canCreateUser: boolean;
  },
  pluginLinks: NavigationLink[],
  pluginBillingLinks: NavigationLink[],
) {
  if (!selectedFacility) return [];

  const _encounterClasses = careConfig.encounterClasses;

  const baseUrl = `/facility/${selectedFacility.id}`;

  const links: NavigationLink[] = [
    {
      name: t("overview"),
      url: `${baseUrl}/overview`,
      section: t("nav_section_care"),
      icon: <LayoutDashboard className="size-4" />,
    },
    {
      name: t("appointments"),
      url: `${baseUrl}/appointments`,
      section: t("nav_section_care"),
      icon: <CalendarDays className="size-4" />,
      visibility: permissions.canViewAppointments,
    },
    {
      name: t("queues"),
      url: `${baseUrl}/queues`,
      section: t("nav_section_care"),
      icon: <ListOrdered className="size-4" />,
      visibility: permissions.canViewAppointments,
    },
    {
      name: t("patients"),
      url: `${baseUrl}/patients`,
      section: t("nav_section_care"),
      icon: <Users className="size-4" />,
      visibility:
        permissions.canWriteAppointment ||
        permissions.canListEncounters ||
        permissions.canCreateEncounter,
    },
    {
      name: t("services"),
      url: `${baseUrl}/services`,
      section: t("nav_section_catalogs"),
      icon: <Stethoscope className="size-4" />,
      visibility:
        permissions.canUpdateFacility ||
        permissions.canManageFacilityOrganization,
    },
    {
      name: t("resource"),
      url: `${baseUrl}/resource`,
      section: t("nav_section_catalogs"),
      icon: <Boxes className="size-4" />,
      visibility: permissions.canUpdateFacility,
    },
    {
      name: t("users"),
      url: `${baseUrl}/users`,
      section: t("nav_section_catalogs"),
      icon: <UsersRound className="size-4" />,
      visibility:
        permissions.canCreateUser ||
        permissions.canManageFacilityOrganizationUsers,
    },
    {
      name: t("billing"),
      url: `${baseUrl}/billing`,
      section: t("nav_section_admin"),
      icon: <Receipt className="size-4" />,
      visibility: false,
      children: [
        {
          name: t("accounts"),
          url: `${baseUrl}/billing/account`,
        },
        {
          name: t("invoices"),
          url: `${baseUrl}/billing/invoices`,
        },
        {
          name: t("payments"),
          url: `${baseUrl}/billing/payments`,
        },
        ...pluginBillingLinks.map((l) => ({
          ...l,
          url: `${baseUrl}${l.url}`,
        })),
      ],
    },
    {
      name: "App TV",
      url: `${baseUrl}/tv_citas`,
      section: t("nav_section_admin"),
      icon: <Tv className="size-4" />,
      visibility: true,
    },
    {
      name: t("settings"),
      url: `${baseUrl}/settings/general`,
      section: t("nav_section_admin"),
      icon: <Settings2 className="size-4" />,
      visibility:
        permissions.canUpdateFacility ||
        permissions.canManageFacilityOrganization ||
        permissions.canCreateUser,
      children: [
        {
          name: t("general"),
          url: `${baseUrl}/settings/general`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("departments"),
          url: `${baseUrl}/settings/departments`,
          visibility:
            permissions.canManageFacilityOrganization ||
            permissions.canManageFacilityOrganizationUsers,
        },
        {
          name: t("locations"),
          url: `${baseUrl}/settings/locations`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("devices"),
          url: `${baseUrl}/settings/devices`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("specimen_definitions"),
          url: `${baseUrl}/settings/specimen_definitions`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("observation_definitions"),
          url: `${baseUrl}/settings/observation_definitions`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("activity_definitions"),
          url: `${baseUrl}/settings/activity_definitions`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("billing"),
          url: `${baseUrl}/settings/billing`,
          visibility: false,
        },
        {
          name: t("charge_item_definitions"),
          url: `${baseUrl}/settings/charge_item_definitions`,
          visibility: false,
        },
        {
          name: t("healthcare_services"),
          url: `${baseUrl}/settings/healthcare_services`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("product_knowledge"),
          url: `${baseUrl}/settings/product_knowledge`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("product"),
          url: `${baseUrl}/settings/product`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("token_category"),
          url: `${baseUrl}/settings/token_category`,
          visibility: permissions.canWriteTokenCategory,
        },
        {
          name: t("patient_identifier_config"),
          url: `${baseUrl}/settings/patient_identifier_config`,
          visibility: permissions.canReadPatientIdentifierConfig,
        },
        {
          name: t("tag_config"),
          url: `${baseUrl}/settings/tag_config`,
          visibility: permissions.canUpdateFacility,
        },
        {
          name: t("templates"),
          url: `${baseUrl}/template`,
          visibility: permissions.canListTemplate,
        },
      ],
    },
  ];

  return [
    ...links,
    ...pluginLinks.map((l) => ({
      ...l,
      url: `${baseUrl}/${l.url}`,
    })),
  ];
}

export function FacilityNav({ selectedFacility }: FacilityNavProps) {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const careApps = useCareApps();
  const pluginNavItems = careApps.flatMap((c) =>
    !c.isLoading && c.navItems ? c.navItems : [],
  ) as NavigationLink[];

  const pluginBillingNavItems = careApps.flatMap((c) =>
    !c.isLoading && c.billingNavItems ? c.billingNavItems : [],
  ) as NavigationLink[];

  const { facility } = useCurrentFacility();

  const {
    canViewAppointments,
    canListEncounters,
    canWriteAppointment,
    canCreateEncounter,
    canReadEncounter,
    canListTokenCategories,
    canWriteTokenCategory,
    canReadPatientIdentifierConfig,
    canListTemplate,
    canUpdateFacility,
    canManageFacilityOrganization,
    canManageFacilityOrganizationUsers,
    canCreateUser,
  } = getPermissions(hasPermission, facility?.permissions ?? []);
  const permissions = {
    canViewAppointments,
    canListEncounters,
    canWriteAppointment,
    canCreateEncounter,
    canReadEncounter,
    canListTokenCategories,
    canWriteTokenCategory,
    canReadPatientIdentifierConfig,
    canListTemplate,
    canUpdateFacility,
    canManageFacilityOrganization,
    canManageFacilityOrganizationUsers,
    canCreateUser,
  };
  return (
    <NavMain
      links={generateFacilityLinks(
        selectedFacility,
        t,
        permissions,
        pluginNavItems,
        pluginBillingNavItems,
      )}
    />
  );
}
