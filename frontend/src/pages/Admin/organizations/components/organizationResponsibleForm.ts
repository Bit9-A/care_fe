import * as z from "zod";

import {
  OrgType,
  Organization,
  OrganizationCreate,
  OrganizationResponsible,
  OrganizationResponsibleInput,
  OrganizationUpdate,
} from "@/types/organization/organization";

export const RESPONSIBLE_NAME_MAX_LENGTH = 100;
export const RESPONSIBLE_PHONE_MAX_LENGTH = 20;
export const RESPONSIBLE_PHONE_MIN_DIGITS = 7;
export const RESPONSIBLE_EMAIL_MAX_LENGTH = 254;

const CEDULA_REMAINDER_RE = /^[0-9.\-\s]+$/;
const CEDULA_DIGITS_RE = /^[1-9]\d{4,8}$/;
const RESPONSIBLE_PHONE_RE = /^\+?[0-9\-\s()]+$/;
const EMAIL_SCHEMA = z.email();

export interface ResponsibleFormFields {
  cedula: string;
  first_name: string;
  second_name: string;
  first_surname: string;
  second_surname: string;
  phone_number: string;
  email: string;
}

export interface AdminOrganizationFormValues {
  name: string;
  description: string;
  org_type: OrgType;
  include_responsible: boolean;
  responsible: ResponsibleFormFields;
}

export interface OrganizationFormValidationMessages {
  required: string;
  invalidCedula: string;
  invalidPhone: string;
  invalidEmail: string;
  maxLength: (max: number) => string;
}

export function normalizeVeCedula(rawValue: string): string | null {
  let text = (rawValue || "").trim().toUpperCase();
  if (!text) {
    return null;
  }

  let nationality = "V";
  if (/^[A-Z]/.test(text)) {
    const prefix = text[0];
    if (prefix !== "V" && prefix !== "E") {
      return null;
    }
    nationality = prefix;
    text = text.slice(1).trim();
  }

  if (!text || !CEDULA_REMAINDER_RE.test(text)) {
    return null;
  }

  const digits = text.replace(/\D/g, "").replace(/^0+/, "");
  if (!CEDULA_DIGITS_RE.test(digits)) {
    return null;
  }

  return `${nationality}-${digits}`;
}

export function isValidVeCedula(rawValue: string): boolean {
  return normalizeVeCedula(rawValue) !== null;
}

export function isValidResponsiblePhone(rawValue: string): boolean {
  const cleaned = (rawValue || "").trim();
  if (
    !cleaned ||
    cleaned.length > RESPONSIBLE_PHONE_MAX_LENGTH ||
    !RESPONSIBLE_PHONE_RE.test(cleaned)
  ) {
    return false;
  }
  const digits = cleaned.replace(/\D/g, "");
  return digits.length >= RESPONSIBLE_PHONE_MIN_DIGITS;
}

export function isValidResponsibleEmail(rawValue: string): boolean {
  const cleaned = (rawValue || "").trim().toLowerCase();
  if (!cleaned || cleaned.length > RESPONSIBLE_EMAIL_MAX_LENGTH) {
    return false;
  }
  return EMAIL_SCHEMA.safeParse(cleaned).success;
}

export function emptyResponsibleFormFields(): ResponsibleFormFields {
  return {
    cedula: "",
    first_name: "",
    second_name: "",
    first_surname: "",
    second_surname: "",
    phone_number: "",
    email: "",
  };
}

export function responsibleToFormFields(
  responsible?: OrganizationResponsible | null,
): ResponsibleFormFields {
  if (!responsible) {
    return emptyResponsibleFormFields();
  }

  return {
    cedula: responsible.cedula || "",
    first_name: responsible.first_name || "",
    second_name: responsible.second_name || "",
    first_surname: responsible.first_surname || "",
    second_surname: responsible.second_surname || "",
    phone_number: responsible.phone_number || "",
    email: responsible.email || "",
  };
}

export function getAdminOrganizationFormDefaultValues(
  organizationType: OrgType,
  org?: Organization,
): AdminOrganizationFormValues {
  if (org) {
    const isGovt = org.org_type === OrgType.GOVT;
    const hasResponsible = isGovt && Boolean(org.responsible);
    return {
      name: org.name || "",
      description: org.description || "",
      org_type: org.org_type as OrgType,
      include_responsible: hasResponsible,
      responsible: hasResponsible
        ? responsibleToFormFields(org.responsible)
        : emptyResponsibleFormFields(),
    };
  }

  return {
    name: "",
    description: "",
    org_type: organizationType,
    include_responsible: false,
    responsible: emptyResponsibleFormFields(),
  };
}

export const responsibleFormFieldsSchema = z.object({
  cedula: z.string(),
  first_name: z.string(),
  second_name: z.string(),
  first_surname: z.string(),
  second_surname: z.string(),
  phone_number: z.string(),
  email: z.string(),
});

export function validateResponsibleFormFields(
  includeResponsible: boolean,
  responsible: ResponsibleFormFields,
  ctx: z.RefinementCtx,
  messages: OrganizationFormValidationMessages,
): void {
  if (!includeResponsible) {
    return;
  }

  const cedula = responsible.cedula.trim();
  if (!cedula) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "cedula"],
      message: messages.required,
    });
  } else if (!isValidVeCedula(cedula)) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "cedula"],
      message: messages.invalidCedula,
    });
  }

  const firstName = responsible.first_name.trim();
  if (!firstName) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "first_name"],
      message: messages.required,
    });
  } else if (firstName.length > RESPONSIBLE_NAME_MAX_LENGTH) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "first_name"],
      message: messages.maxLength(RESPONSIBLE_NAME_MAX_LENGTH),
    });
  }

  const secondName = responsible.second_name.trim();
  if (secondName.length > RESPONSIBLE_NAME_MAX_LENGTH) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "second_name"],
      message: messages.maxLength(RESPONSIBLE_NAME_MAX_LENGTH),
    });
  }

  const firstSurname = responsible.first_surname.trim();
  if (!firstSurname) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "first_surname"],
      message: messages.required,
    });
  } else if (firstSurname.length > RESPONSIBLE_NAME_MAX_LENGTH) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "first_surname"],
      message: messages.maxLength(RESPONSIBLE_NAME_MAX_LENGTH),
    });
  }

  const secondSurname = responsible.second_surname.trim();
  if (secondSurname.length > RESPONSIBLE_NAME_MAX_LENGTH) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "second_surname"],
      message: messages.maxLength(RESPONSIBLE_NAME_MAX_LENGTH),
    });
  }

  const phoneNumber = responsible.phone_number.trim();
  if (!phoneNumber) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "phone_number"],
      message: messages.required,
    });
  } else if (!isValidResponsiblePhone(phoneNumber)) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "phone_number"],
      message: messages.invalidPhone,
    });
  }

  const email = responsible.email.trim();
  if (!email) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "email"],
      message: messages.required,
    });
  } else if (!isValidResponsibleEmail(email)) {
    ctx.addIssue({
      code: "custom",
      path: ["responsible", "email"],
      message: messages.invalidEmail,
    });
  }
}

export function buildResponsibleSubmitValue(
  includeResponsible: boolean,
  responsible: ResponsibleFormFields,
  options: {
    isEditMode: boolean;
    hadExistingResponsible: boolean;
  },
): OrganizationResponsibleInput | null | undefined {
  if (includeResponsible) {
    const normalizedCedula = normalizeVeCedula(responsible.cedula);
    return {
      cedula: normalizedCedula ?? responsible.cedula.trim(),
      first_name: responsible.first_name.trim(),
      second_name: responsible.second_name.trim(),
      first_surname: responsible.first_surname.trim(),
      second_surname: responsible.second_surname.trim(),
      phone_number: responsible.phone_number.trim(),
      email: responsible.email.trim().toLowerCase(),
    };
  }

  if (options.isEditMode && options.hadExistingResponsible) {
    return null;
  }

  return undefined;
}

export function createAdminOrganizationFormSchema(
  messages: OrganizationFormValidationMessages,
) {
  return z
    .object({
      name: z.string().trim().min(1, { error: messages.required }),
      description: z.string(),
      org_type: z.enum(OrgType),
      include_responsible: z.boolean(),
      responsible: responsibleFormFieldsSchema,
    })
    .superRefine((values, ctx) => {
      if (values.org_type !== OrgType.GOVT) {
        return;
      }

      validateResponsibleFormFields(
        values.include_responsible,
        values.responsible,
        ctx,
        messages,
      );
    });
}

export function buildOrganizationSubmitPayload(
  values: AdminOrganizationFormValues,
  options: {
    isEditMode: boolean;
    hadResponsible: boolean;
    parentId?: string;
  },
): OrganizationCreate | OrganizationUpdate {
  const parentOrgId =
    values.org_type === OrgType.ROLE ? undefined : options.parentId;
  const base: OrganizationCreate = {
    name: values.name.trim(),
    description: values.description.trim() || undefined,
    org_type: values.org_type,
    parent: parentOrgId,
  };

  if (values.org_type !== OrgType.GOVT) {
    return base;
  }

  const responsible = buildResponsibleSubmitValue(
    values.include_responsible,
    values.responsible,
    {
      isEditMode: options.isEditMode,
      hadExistingResponsible: options.hadResponsible,
    },
  );

  if (responsible !== undefined) {
    return {
      ...base,
      responsible,
    };
  }

  return base;
}
