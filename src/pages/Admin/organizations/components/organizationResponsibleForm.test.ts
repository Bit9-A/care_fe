import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { OrgType, Organization } from "@/types/organization/organization";

import {
  AdminOrganizationFormValues,
  buildOrganizationSubmitPayload,
  createAdminOrganizationFormSchema,
  emptyResponsibleFormFields,
  getAdminOrganizationFormDefaultValues,
  isValidResponsibleEmail,
  isValidResponsiblePhone,
  isValidVeCedula,
  normalizeVeCedula,
} from "./organizationResponsibleForm";

const TEST_MESSAGES = {
  required: "required",
  invalidCedula: "invalid_cedula",
  invalidPhone: "invalid_phone",
  invalidEmail: "invalid_email",
  maxLength: (max: number) => `max_${max}`,
};

function makeValues(
  overrides: Partial<AdminOrganizationFormValues> = {},
): AdminOrganizationFormValues {
  return {
    name: "ASIC San Cristóbal",
    description: "Primary health area",
    org_type: OrgType.GOVT,
    include_responsible: false,
    responsible: emptyResponsibleFormFields(),
    ...overrides,
  };
}

function makeGovtOrg(
  responsible: Organization["responsible"] = null,
): Organization {
  return {
    id: "org-1",
    name: "ASIC San Cristóbal",
    description: "Primary health area",
    org_type: "govt",
    level_cache: 2,
    has_children: false,
    active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    metadata: { govt_org_type: "asic" },
    permissions: [],
    responsible,
  };
}

describe("normalizeVeCedula & isValidVeCedula", () => {
  test("normalizes valid Venezuelan cédulas with or without prefix and separators", () => {
    assert.equal(normalizeVeCedula("V-31060856"), "V-31060856");
    assert.equal(normalizeVeCedula("v-031060856"), "V-31060856");
    assert.equal(normalizeVeCedula("31.060.856"), "V-31060856");
    assert.equal(normalizeVeCedula("31060856"), "V-31060856");
    assert.equal(normalizeVeCedula("E-81234567"), "E-81234567");
    assert.equal(normalizeVeCedula("e 81.234.567"), "E-81234567");
    assert.equal(normalizeVeCedula("12345"), "V-12345");
    assert.equal(normalizeVeCedula("123456789"), "V-123456789");
    assert.equal(isValidVeCedula("V-31060856"), true);
  });

  test("rejects invalid prefixes, lengths, and characters", () => {
    assert.equal(normalizeVeCedula(""), null);
    assert.equal(normalizeVeCedula("   "), null);
    assert.equal(normalizeVeCedula("P-12345678"), null);
    assert.equal(normalizeVeCedula("1234"), null);
    assert.equal(normalizeVeCedula("1234567890"), null);
    assert.equal(normalizeVeCedula("00000000"), null);
    assert.equal(normalizeVeCedula("V-3106abc8"), null);
    assert.equal(isValidVeCedula("J-12345678"), false);
  });
});

describe("isValidResponsiblePhone & isValidResponsibleEmail", () => {
  test("validates phone format, minimum digits, and max length", () => {
    assert.equal(isValidResponsiblePhone("+58 414-1234567"), true);
    assert.equal(isValidResponsiblePhone("(0276) 123-4567"), true);
    assert.equal(isValidResponsiblePhone("04141234567"), true);
    assert.equal(isValidResponsiblePhone("123456"), false);
    assert.equal(isValidResponsiblePhone("abc1234567"), false);
    assert.equal(isValidResponsiblePhone("+58 414 123 456 789 012"), false);
  });

  test("validates email addresses", () => {
    assert.equal(isValidResponsibleEmail("maria.perez@salud.gob.ve"), true);
    assert.equal(isValidResponsibleEmail("invalid-email"), false);
    assert.equal(isValidResponsibleEmail(""), false);
  });
});

describe("createAdminOrganizationFormSchema", () => {
  const schema = createAdminOrganizationFormSchema(TEST_MESSAGES);

  test("allows submitting without responsible when toggle is off", () => {
    const result = schema.safeParse(
      makeValues({
        include_responsible: false,
        responsible: {
          cedula: "invalid",
          first_name: "",
          second_name: "",
          first_surname: "",
          second_surname: "",
          phone_number: "123",
          email: "not-an-email",
        },
      }),
    );
    assert.equal(result.success, true);
  });

  test("validates all 5 required responsible fields when toggle is on while keeping second names optional", () => {
    const missingResult = schema.safeParse(
      makeValues({
        include_responsible: true,
        responsible: emptyResponsibleFormFields(),
      }),
    );
    assert.equal(missingResult.success, false);
    if (!missingResult.success) {
      const paths = missingResult.error.issues.map((issue) =>
        issue.path.join("."),
      );
      assert.deepEqual(paths.sort(), [
        "responsible.cedula",
        "responsible.email",
        "responsible.first_name",
        "responsible.first_surname",
        "responsible.phone_number",
      ]);
    }

    const validResult = schema.safeParse(
      makeValues({
        include_responsible: true,
        responsible: {
          cedula: "31.060.856",
          first_name: "María",
          second_name: "",
          first_surname: "Pérez",
          second_surname: "",
          phone_number: "+58 414-1234567",
          email: "maria.perez@salud.gob.ve",
        },
      }),
    );
    assert.equal(validResult.success, true);
  });

  test("rejects malformed cedula, phone, and email when toggle is on", () => {
    const result = schema.safeParse(
      makeValues({
        include_responsible: true,
        responsible: {
          cedula: "P-1234",
          first_name: "María",
          second_name: "Elena",
          first_surname: "Pérez",
          second_surname: "Gómez",
          phone_number: "123",
          email: "bad@",
        },
      }),
    );
    assert.equal(result.success, false);
    if (!result.success) {
      const byPath = Object.fromEntries(
        result.error.issues.map((issue) => [
          issue.path.join("."),
          issue.message,
        ]),
      );
      assert.equal(byPath["responsible.cedula"], "invalid_cedula");
      assert.equal(byPath["responsible.phone_number"], "invalid_phone");
      assert.equal(byPath["responsible.email"], "invalid_email");
    }
  });
});

describe("getAdminOrganizationFormDefaultValues", () => {
  test("defaults toggle OFF on create and ON with prefilled fields on edit with responsible", () => {
    const createDefaults = getAdminOrganizationFormDefaultValues(OrgType.GOVT);
    assert.equal(createDefaults.include_responsible, false);
    assert.equal(createDefaults.responsible.cedula, "");

    const orgWithResponsible = makeGovtOrg({
      id: "resp-1",
      cedula: "V-31060856",
      first_name: "María",
      second_name: "Elena",
      first_surname: "Pérez",
      second_surname: "Gómez",
      full_name: "María Elena Pérez Gómez",
      phone_number: "+58 414-1234567",
      email: "maria@salud.gob.ve",
    });

    const editDefaults = getAdminOrganizationFormDefaultValues(
      OrgType.GOVT,
      orgWithResponsible,
    );
    assert.equal(editDefaults.include_responsible, true);
    assert.equal(editDefaults.responsible.cedula, "V-31060856");
    assert.equal(editDefaults.responsible.first_name, "María");
    assert.equal(editDefaults.responsible.second_name, "Elena");
    assert.equal(editDefaults.responsible.first_surname, "Pérez");
    assert.equal(editDefaults.responsible.second_surname, "Gómez");
    assert.equal(editDefaults.responsible.phone_number, "+58 414-1234567");
    assert.equal(editDefaults.responsible.email, "maria@salud.gob.ve");
  });
});

describe("buildOrganizationSubmitPayload", () => {
  test("omits responsible on create when toggle is off", () => {
    const payload = buildOrganizationSubmitPayload(makeValues(), {
      isEditMode: false,
      hadResponsible: false,
      parentId: "state-1",
    });
    assert.equal("responsible" in payload, false);
    assert.equal(payload.parent, "state-1");
  });

  test("sends trimmed and normalized responsible when toggle is on", () => {
    const payload = buildOrganizationSubmitPayload(
      makeValues({
        include_responsible: true,
        responsible: {
          cedula: " 31.060.856 ",
          first_name: " María ",
          second_name: "  ",
          first_surname: " Pérez ",
          second_surname: " Gómez ",
          phone_number: " +58 414-1234567 ",
          email: " Maria.Perez@Salud.Gob.VE ",
        },
      }),
      {
        isEditMode: false,
        hadResponsible: false,
        parentId: "state-1",
      },
    );

    assert.deepEqual(payload.responsible, {
      cedula: "V-31060856",
      first_name: "María",
      second_name: "",
      first_surname: "Pérez",
      second_surname: "Gómez",
      phone_number: "+58 414-1234567",
      email: "maria.perez@salud.gob.ve",
    });
  });

  test("sends responsible: null on edit when clearing an existing responsible", () => {
    const payload = buildOrganizationSubmitPayload(
      makeValues({ include_responsible: false }),
      {
        isEditMode: true,
        hadResponsible: true,
        parentId: "state-1",
      },
    );
    assert.equal("responsible" in payload, true);
    assert.equal(payload.responsible, null);
  });

  test("omits responsible on edit when org had no responsible and toggle stays off", () => {
    const payload = buildOrganizationSubmitPayload(
      makeValues({ include_responsible: false }),
      {
        isEditMode: true,
        hadResponsible: false,
        parentId: "state-1",
      },
    );
    assert.equal("responsible" in payload, false);
  });

  test("never sends responsible for non-GOVT organization types", () => {
    for (const orgType of [
      OrgType.TEAM,
      OrgType.ROLE,
      OrgType.PRODUCT_SUPPLIER,
    ]) {
      const payload = buildOrganizationSubmitPayload(
        makeValues({
          org_type: orgType,
          include_responsible: true,
        }),
        {
          isEditMode: true,
          hadResponsible: true,
          parentId: "parent-1",
        },
      );
      assert.equal("responsible" in payload, false);
    }
  });
});
