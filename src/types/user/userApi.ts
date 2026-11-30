import { HttpMethod, PaginatedResponse, Type } from "@/Utils/request/types";
import {
  CurrentUserRead,
  GenerateServiceAccountTokenResponse,
  UserCreate,
  UserRead,
  UserReadMinimal,
  UserUpdate,
} from "@/types/user/user";
import { UserPreferenceRequest } from "@/types/user/userPreferences";

export interface UserCedulaLookupRequest {
  nacionalidad?: "V" | "E";
  cedula: string;
}

export interface UserCedulaLookupResponse {
  lookup_status:
    | "found_local"
    | "found_deleted_local"
    | "found_external"
    | "not_found"
    | "external_unavailable";
  source: string;
  cached: boolean;
  exists_locally: boolean;
  can_create: boolean;
  normalized_cedula: string;
  nacionalidad: "V" | "E";
  cedula_number: string;
  existing_user: {
    id: string;
    username: string;
    first_name: string;
    last_name: string;
    user_type: string | null;
    mpps_code: string | null;
    doctor_medical_council_registration: string | null;
    is_active: boolean;
  } | null;
  prefill: {
    first_name: string;
    last_name: string;
    primer_nombre: string;
    segundo_nombre: string;
    primer_apellido: string;
    segundo_apellido: string;
    date_of_birth: string | null;
    rif: string | null;
  } | null;
  warnings: string[];
  message: string;
}

export default {
  list: {
    path: "/api/v1/users/",
    method: HttpMethod.GET,
    TRes: Type<PaginatedResponse<UserReadMinimal>>(),
  },
  create: {
    path: "/api/v1/users/",
    method: HttpMethod.POST,
    TRes: Type<UserReadMinimal>(),
    TBody: Type<UserCreate>(),
  },
  get: {
    path: "/api/v1/users/{username}/",
    method: HttpMethod.GET,
    TRes: Type<UserRead>(),
  },
  update: {
    path: "/api/v1/users/{username}/",
    method: HttpMethod.PUT,
    TRes: Type<UserReadMinimal>(),
    TBody: Type<UserUpdate>(),
  },
  delete: {
    path: "/api/v1/users/{username}/",
    method: HttpMethod.DELETE,
    TRes: Type<Record<string, never>>(),
    TBody: Type<void>(),
  },
  checkUsername: {
    path: "/api/v1/users/{username}/check_availability/",
    method: HttpMethod.GET,
    TRes: Type<void>(),
  },
  currentUser: {
    path: "/api/v1/users/getcurrentuser/",
    method: HttpMethod.GET,
    TRes: Type<CurrentUserRead>(),
  },
  uploadProfilePicture: {
    path: "/api/v1/users/{username}/profile_picture/",
    method: HttpMethod.POST,
    TRes: Type<void>(),
    TBody: Type<FormData>(),
  },
  deleteProfilePicture: {
    path: "/api/v1/users/{username}/profile_picture/",
    method: HttpMethod.DELETE,
    TRes: Type<void>(),
    TBody: Type<void>(),
  },
  generateServiceAccountToken: {
    path: "/api/v1/users/{username}/generate_service_account_token/",
    method: HttpMethod.POST,
    TRes: Type<GenerateServiceAccountTokenResponse>(),
  },
  revokeServiceAccountToken: {
    path: "/api/v1/users/{username}/revoke_service_account_token/",
    method: HttpMethod.DELETE,
    TRes: Type<void>(),
  },
  setPreferences: {
    path: "/api/v1/users/set_preferences/",
    method: HttpMethod.POST,
    TRes: Type<CurrentUserRead>(),
    TBody: Type<UserPreferenceRequest>(),
  },
  cedulaLookup: {
    path: "/api/v1/users/cedula_lookup/",
    method: HttpMethod.POST,
    TRes: Type<UserCedulaLookupResponse>(),
    TBody: Type<UserCedulaLookupRequest>(),
  },
} as const;
