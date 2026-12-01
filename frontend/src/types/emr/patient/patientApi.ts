import { HttpMethod, PaginatedResponse, Type } from "@/Utils/request/types";
import { UserReadMinimal } from "@/types/user/user";

import {
  PatientCreate,
  PatientRead,
  PatientSearchRequest,
  PatientSearchResponse,
  PatientSearchRetrieveRequest,
  PatientUpdate,
} from "./patient";

export interface CedulaLookupRequest {
  nacionalidad?: "V" | "E";
  cedula: string;
}

export interface CedulaLookupResponse {
  lookup_status:
    | "found_local"
    | "found_external"
    | "not_found"
    | "external_unavailable";
  source: string;
  cached: boolean;
  exists_locally: boolean;
  fallback_required: boolean;
  normalized_cedula: string;
  nacionalidad: "V" | "E";
  cedula_number: string;
  identifier: {
    config_id: string | null;
    system: string;
    value: string;
  };
  existing_patient: {
    id: string | null;
    partial_id: string;
    name: string;
    gender: string;
    year_of_birth: number | null;
    phone_number_masked: string | null;
    can_open_directly: boolean;
  } | null;
  prefill: {
    name: string;
    primer_nombre: string;
    segundo_nombre: string;
    primer_apellido: string;
    segundo_apellido: string;
    date_of_birth: string | null;
    rif: string | null;
    gender: string | null;
    phone_number: string | null;
    address: string | null;
  } | null;
  missing_required_fields: string[];
  warnings: string[];
  message: string;
}

export default {
  create: {
    path: "/api/v1/patient/",
    method: HttpMethod.POST,
    TBody: Type<PatientCreate>(),
    TRes: Type<PatientRead>(),
  },
  update: {
    path: "/api/v1/patient/{id}/",
    method: HttpMethod.PUT,
    TBody: Type<PatientUpdate>(),
    TRes: Type<PatientRead>(),
  },
  list: {
    path: "/api/v1/patient/",
    method: HttpMethod.GET,
    TRes: Type<PaginatedResponse<PatientRead>>(),
  },
  get: {
    path: "/api/v1/patient/{id}/",
    method: HttpMethod.GET,
    TRes: Type<PatientRead>(),
    TQuery: Type<{ facility?: string }>(),
  },

  // Patient Search
  search: {
    path: "/api/v1/patient/search/",
    method: HttpMethod.POST,
    TBody: Type<PatientSearchRequest>(),
    TRes: Type<PatientSearchResponse>(),
  },

  searchRetrieve: {
    path: "/api/v1/patient/search_retrieve/",
    method: HttpMethod.POST,
    TBody: Type<PatientSearchRetrieveRequest>(),
    TRes: Type<PatientRead>(),
  },

  // User Management
  addUser: {
    path: "/api/v1/patient/{patientId}/add_user/",
    method: HttpMethod.POST,
    TBody: Type<{ user: string; role: string }>(),
    TRes: Type<UserReadMinimal>(),
  },
  listUsers: {
    path: "/api/v1/patient/{patientId}/get_users/",
    method: HttpMethod.GET,
    TRes: Type<PaginatedResponse<UserReadMinimal>>(),
  },
  removeUser: {
    path: "/api/v1/patient/{patientId}/delete_user/",
    method: HttpMethod.POST,
    TRes: Type<{ user: string }>(),
  },

  // Tag-related endpoints
  setInstanceTags: {
    path: "/api/v1/patient/{external_id}/set_instance_tags/",
    method: HttpMethod.POST,
    TBody: Type<{ tags: string[] }>(),
    TRes: Type<PatientRead>(),
  },
  removeInstanceTags: {
    path: "/api/v1/patient/{external_id}/remove_instance_tags/",
    method: HttpMethod.POST,
    TBody: Type<{ tags: string[] }>(),
    TRes: Type<PatientRead>(),
  },
  setFacilityTags: {
    path: "/api/v1/patient/{external_id}/set_facility_tags/",
    method: HttpMethod.POST,
    TBody: Type<{ tags: string[]; facility: string | null }>(),
    TRes: Type<PatientRead>(),
  },
  removeFacilityTags: {
    path: "/api/v1/patient/{external_id}/remove_facility_tags/",
    method: HttpMethod.POST,
    TBody: Type<{ tags: string[]; facility: string | null }>(),
    TRes: Type<PatientRead>(),
  },

  // Venezuelan Cedula Lookup (M1)
  cedulaLookup: {
    path: "/api/v1/patient/cedula_lookup/",
    method: HttpMethod.POST,
    TBody: Type<CedulaLookupRequest>(),
    TRes: Type<CedulaLookupResponse>(),
  },
} as const;
