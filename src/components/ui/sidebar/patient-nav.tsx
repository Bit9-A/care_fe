import { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { NavMain, NavigationLink } from "@/components/ui/sidebar/nav-main";
import { PatientSwitcher } from "@/components/ui/sidebar/patient-switcher";

import { usePatientContext } from "@/hooks/usePatientUser";

import { PublicPatientRead } from "@/types/emr/patient/patient";

function generatePatientLinks(
  selectedUser: PublicPatientRead | null,
  t: TFunction,
): NavigationLink[] {
  if (!selectedUser) return [];

  const { geo_organization } = selectedUser;
  let parentOrganization = geo_organization?.parent;
  while (parentOrganization?.parent) {
    if (parentOrganization.level_cache === 1) {
      break;
    }
    parentOrganization = parentOrganization.parent;
  }

  const queryParams = new URLSearchParams();

  if (parentOrganization?.id) {
    queryParams.set("organization", String(parentOrganization.id));
  }

  const nearbyQuery = queryParams.toString();

  return [
    {
      name: t("appointments"),
      url: "/patient/home",
      icon: <CareIcon icon="d-calendar" />,
    },
    {
      name: t("nearby_facilities"),
      url: nearbyQuery ? `/nearby_facilities/?${nearbyQuery}` : "/nearby_facilities",
      icon: <CareIcon icon="d-hospital" />,
    },
  ];
}

export function PatientNav() {
  const { t } = useTranslation();
  const patientUserContext = usePatientContext();
  const selectedPatient = patientUserContext?.selectedPatient;

  return (
    <>
      <PatientSwitcher />
      <NavMain links={generatePatientLinks(selectedPatient, t)} />
    </>
  );
}
