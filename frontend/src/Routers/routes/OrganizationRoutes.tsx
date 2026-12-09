import { AppRoutes } from "@/Routers/AppRouter";
import OrganizationFacilities from "@/pages/Organization/OrganizationFacilities";
import OrganizationGeoSalud from "@/pages/Organization/OrganizationGeoSalud";
import OrganizationIndex from "@/pages/Organization/OrganizationIndex";
import OrganizationIndicadores from "@/pages/Organization/OrganizationIndicadores";
import OrganizationPatients from "@/pages/Organization/OrganizationPatients";
import OrganizationUsers from "@/pages/Organization/OrganizationUsers";
import OrganizationView from "@/pages/Organization/OrganizationView";
import ResponsibilityLanding from "@/pages/Organization/ResponsibilityLanding";

const OrganizationRoutes: AppRoutes = {
  "/organization": () => <OrganizationIndex />,
  "/organization/:id": ({ id }) => <OrganizationView id={id} />,
  "/organization/:id/users": ({ id }) => <OrganizationUsers id={id} />,
  "/organization/:id/patients": ({ id }) => <OrganizationPatients id={id} />,
  "/organization/:id/facilities": ({ id }) => (
    <OrganizationFacilities id={id} />
  ),
  "/organization/:id/geosalud": ({ id }) => <OrganizationGeoSalud id={id} />,
  "/organization/:id/indicadores": ({ id }) => (
    <OrganizationIndicadores id={id} />
  ),
  "/organization/:id/service_accounts": ({ id }) => (
    <OrganizationUsers id={id} isServiceAccount={true} />
  ),
  "/organization/:navOrganizationId/children/:id": ({
    navOrganizationId,
    id,
  }) => <OrganizationView id={id} navOrganizationId={navOrganizationId} />,
  "/organization/:navOrganizationId/children/:id/users": ({
    navOrganizationId,
    id,
  }) => <OrganizationUsers id={id} navOrganizationId={navOrganizationId} />,
  "/organization/:navOrganizationId/children/:id/patients": ({
    navOrganizationId,
    id,
  }) => <OrganizationPatients id={id} navOrganizationId={navOrganizationId} />,
  "/organization/:navOrganizationId/children/:id/facilities": ({
    navOrganizationId,
    id,
  }) => (
    <OrganizationFacilities id={id} navOrganizationId={navOrganizationId} />
  ),
  "/organization/:navOrganizationId/children/:id/geosalud": ({
    navOrganizationId,
    id,
  }) => <OrganizationGeoSalud id={id} navOrganizationId={navOrganizationId} />,
  "/organization/:navOrganizationId/children/:id/indicadores": ({
    navOrganizationId,
    id,
  }) => (
    <OrganizationIndicadores id={id} navOrganizationId={navOrganizationId} />
  ),
  "/organization/:navOrganizationId/children/:id/service_accounts": ({
    navOrganizationId,
    id,
  }) => (
    <OrganizationUsers
      id={id}
      isServiceAccount={true}
      navOrganizationId={navOrganizationId}
    />
  ),

  // Responsibility routes (role orgs with scoped context)
  // Landing page checks permissions: admins see users, members see patients
  "/responsibilities/:id": ({ id }) => <ResponsibilityLanding id={id} />,
  "/responsibilities/:id/users": ({ id }) => (
    <OrganizationUsers id={id} routeContext="responsibility" />
  ),
  "/responsibilities/:id/patients": ({ id }) => (
    <OrganizationPatients id={id} routeContext="responsibility" />
  ),
};

export default OrganizationRoutes;
