import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import * as z from "zod";

import { cn } from "@/lib/utils";

import CareIcon from "@/CAREUI/icons/CareIcon";

import Autocomplete from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/input-password";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { UserCedulaLookupField } from "@/components/Users/UserCedulaLookupField";
import {
  ValidationHelper,
  validateRule,
} from "@/components/Users/UserFormValidations";
import { RoleOrgAccessEditor } from "@/components/Users/UserRoleOrganizationAccess";

import { GENDERS, GENDER_TYPES, NAME_PREFIXES } from "@/common/constants";

import mutate from "@/Utils/request/mutate";
import query from "@/Utils/request/query";
import validators from "@/Utils/validators";
import GovtOrganizationPicker from "@/components/Organization/GovtOrganizationPicker";
import { Organization } from "@/types/organization/organization";
import organizationApi from "@/types/organization/organizationApi";
import {
  UserCreate,
  UserReadMinimal,
  UserType,
  UserUpdate,
} from "@/types/user/user";
import userApi from "@/types/user/userApi";
import careConfig from "@careConfig";

interface Props {
  onSubmitSuccess?: (
    user: UserReadMinimal,
    meta?: { roleOrgIds: string[] },
  ) => void;
  existingUsername?: string;
  organizationId?: string;
  isServiceAccount?: boolean;
}

export default function UserForm({
  onSubmitSuccess,
  existingUsername,
  organizationId,
  isServiceAccount = false,
}: Props) {
  const { t } = useTranslation();
  const isEditMode = !!existingUsername;
  const queryClient = useQueryClient();
  const [selectedGeoOrg, setSelectedGeoOrg] = useState<Organization | null>(
    null,
  );
  const [isPasswordFieldFocused, setIsPasswordFieldFocused] = useState(false);
  const roleOrgSchema = z.object({
    organization: z.string().min(1, t("select_role_organization")),
    role: z.string().min(1, t("please_select_role")),
  });

  const userFormSchema = z
    .object({
      username: isEditMode
        ? z.string().optional()
        : z
            .string()
            .min(4, t("field_required"))
            .max(16, t("username_not_valid"))
            .regex(/^[a-z0-9_-]*$/, t("username_not_valid"))
            .regex(/^[a-z0-9].*[a-z0-9]$/, t("username_not_valid"))
            .refine(
              (val) => !val.match(/(?:[_-]{2,})/),
              t("username_not_valid"),
            ),
      password_setup_method: z.enum(["immediate", "email"]).optional(),
      password: z.string().optional(),
      c_password: z.string().optional(),
      first_name: z.string().min(1, t("field_required")),
      last_name: z.string().min(1, t("field_required")),
      email: isEditMode
        ? z.string().optional()
        : z.email(t("invalid_email_address")),
      phone_number: validators().phoneNumber.required,
      gender: z.enum(GENDERS, { error: t("gender_is_required") }),
      prefix: z.string().optional(),
      suffix: z.string().optional(),
      geo_organization: z.string().optional(),
      user_type: z
        .enum([
          "doctor",
          "nurse",
          "pharmacist",
          "staff",
          "volunteer",
          "administrator",
        ])
        .optional(),
      cedula:
        !isEditMode && !isServiceAccount
          ? z
              .string()
              .regex(
                /^(V|E)-[1-9][0-9]{4,8}$/,
                "Ingrese una cédula válida (V- o E-)",
              )
          : z.string().optional(),
      mpps_code: z.string().optional(),
      doctor_medical_council_registration: z.string().optional(),
      qualification: z.string().optional(),
      // role_orgs only used in create mode
      role_orgs: isEditMode
        ? z.array(roleOrgSchema).optional()
        : z.array(roleOrgSchema).default([]),
    })
    .refine(
      (data) => {
        if (
          !isEditMode &&
          data.password_setup_method === "immediate" &&
          !isServiceAccount
        ) {
          return !!data.password;
        }
        return true;
      },
      {
        message: t("password_required"),
        path: ["password"],
      },
    )
    .refine(
      (data) => {
        if (
          !isEditMode &&
          data.password_setup_method === "immediate" &&
          data.password
        ) {
          return data.password && data.password === data.c_password;
        }
        return true;
      },
      {
        message: t("password_mismatch"),
        path: ["c_password"],
      },
    )
    .refine(
      (data) => {
        if (
          !isEditMode &&
          data.password_setup_method === "immediate" &&
          data.password
        ) {
          return (
            data.password.length >= 8 &&
            /[a-z]/.test(data.password) &&
            /[A-Z]/.test(data.password) &&
            /[0-9]/.test(data.password)
          );
        }
        return true;
      },
      {
        message: t("new_password_validation"),
        path: ["password"],
      },
    )
    .refine(
      (data) => {
        if (isEditMode || !data.role_orgs?.length) return true;
        return (
          new Set(data.role_orgs.map((entry) => entry.organization)).size ===
          data.role_orgs.length
        );
      },
      {
        message: t("each_role_organization_must_be_unique"),
        path: ["role_orgs"],
      },
    )
    .refine(
      (data) => {
        if (data.user_type === "doctor") {
          return Boolean(data.mpps_code?.trim());
        }
        return true;
      },
      {
        message: "El registro MPPS es obligatorio para médicos",
        path: ["mpps_code"],
      },
    )
    .refine(
      (data) => {
        if (data.user_type === "doctor") {
          return Boolean(data.doctor_medical_council_registration?.trim());
        }
        return true;
      },
      {
        message: "El N° de Colegio de Médicos es obligatorio para médicos",
        path: ["doctor_medical_council_registration"],
      },
    );

  type UserFormValues = z.infer<typeof userFormSchema>;

  const form = useForm({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      username: "",
      password: "",
      c_password: "",
      first_name: "",
      last_name: "",
      email: "",
      phone_number: "",
      prefix: "",
      suffix: "",
      user_type: "staff" as UserType,
      cedula: "",
      mpps_code: "",
      doctor_medical_council_registration: "",
      qualification: "",
      password_setup_method: "immediate",
      role_orgs: [],
    },
  });

  const { data: userData, isLoading: isLoadingUser } = useQuery({
    queryKey: ["user", existingUsername],
    queryFn: query(userApi.get, {
      pathParams: { username: existingUsername! },
    }),
    enabled: !!existingUsername,
  });
  useEffect(() => {
    if (userData && isEditMode) {
      const formData: Partial<UserFormValues> = {
        first_name: userData.first_name,
        last_name: userData.last_name,
        phone_number: userData.phone_number || "",
        gender: userData.gender || undefined,
        prefix: userData.prefix || "",
        suffix: userData.suffix || "",
        user_type: userData.user_type || "staff",
        cedula: userData.cedula || "",
        mpps_code: userData.mpps_code || "",
        doctor_medical_council_registration:
          userData.doctor_medical_council_registration || "",
        qualification: userData.qualification || "",
        geo_organization: userData.geo_organization?.id,
      };
      form.reset(formData);
    }
  }, [userData, form, isEditMode]);

  const [isUsernameFieldFocused, setIsUsernameFieldFocused] = useState(false);

  const usernameInput = form.watch("username") || "";
  const phoneNumber = form.watch("phone_number");

  useEffect(() => {
    if (usernameInput && usernameInput.length > 0 && !isEditMode) {
      form.trigger("username");
    }
  }, [phoneNumber, form, usernameInput, isEditMode]);

  const { isLoading: isUsernameChecking, isError: isUsernameTaken } = useQuery({
    queryKey: ["checkUsername", usernameInput],
    queryFn: query.debounced(userApi.checkUsername, {
      pathParams: { username: usernameInput },
      silent: true,
    }),
    enabled: !form.formState.errors.username && !isEditMode,
  });

  const renderUsernameFeedback = (usernameInput: string) => {
    const {
      errors: { username },
    } = form.formState;
    const isInitialRender = usernameInput === "";

    if (username?.message) {
      return null;
    } else if (isUsernameChecking) {
      return (
        <div className="flex items-center gap-1">
          <CareIcon
            icon="l-spinner"
            className="text-sm text-gray-500 animate-spin"
          />
          <span className="text-gray-500 text-sm">
            {t("checking_availability")}
          </span>
        </div>
      );
    } else if (usernameInput) {
      return validateRule(
        !isUsernameTaken,
        t("username_not_available"),
        isInitialRender,
        t("username_available"),
      );
    }
  };

  const { mutateAsync: createUser, isPending: createPending } = useMutation({
    mutationKey: ["create_user"],
    mutationFn: mutate(userApi.create),
  });

  const { mutateAsync: updateUser, isPending: updatePending } = useMutation({
    mutationKey: ["update_user"],
    mutationFn: mutate(userApi.update, {
      pathParams: { username: existingUsername! },
    }),
  });

  const invalidateUserQueries = (username: string) => {
    [
      ["facilityUsers"],
      ["organizationUsers"],
      ["facilityOrganizationUsers"],
      ["getUserDetails", username],
      ["user", username],
      ["currentUser"],
      ["organization"],
    ].forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
  };

  const handleRequestErrors = (error: unknown) => {
    const errorData = (error as { cause?: { errors?: { msg?: string[] } } })
      ?.cause;
    const messages = errorData?.errors?.msg;

    if (messages?.length) {
      messages.forEach((message) => toast.error(message));
      return;
    }

    toast.error(t("something_went_wrong"));
  };

  const onSubmit = async (data: UserFormValues) => {
    if (isEditMode) {
      const updatePayload: UserUpdate = {
        first_name: data.first_name,
        last_name: data.last_name,
        phone_number: data.phone_number,
        prefix: data.prefix || "",
        suffix: data.suffix || "",
        gender: data.gender,
        geo_organization: data.geo_organization || undefined,
        user_type: data.user_type,
        mpps_code: data.mpps_code || undefined,
        doctor_medical_council_registration:
          data.doctor_medical_council_registration || undefined,
        qualification: data.qualification || undefined,
      };

      try {
        const updatedUser = await updateUser(updatePayload);
        invalidateUserQueries(updatedUser.username);
        toast.success(t("user_updated_successfully"));
        onSubmitSuccess?.(updatedUser);
      } catch (error) {
        handleRequestErrors(error);
      }
    } else {
      const roleOrganizations = (data.role_orgs || []).map((membership) => ({
        organization: membership.organization,
        role: membership.role,
      }));

      const createPayload: UserCreate = {
        username: data.username!,
        password:
          data.password_setup_method === "immediate" && !isServiceAccount
            ? data.password!
            : undefined,
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email!,
        phone_number: data.phone_number,
        prefix: data.prefix || "",
        suffix: data.suffix || "",
        gender: data.gender,
        geo_organization: data.geo_organization || undefined,
        is_service_account: isServiceAccount,
        user_type: isServiceAccount ? undefined : data.user_type,
        cedula: isServiceAccount ? undefined : data.cedula || undefined,
        mpps_code: isServiceAccount ? undefined : data.mpps_code || undefined,
        doctor_medical_council_registration: isServiceAccount
          ? undefined
          : data.doctor_medical_council_registration || undefined,
        qualification: isServiceAccount
          ? undefined
          : data.qualification || undefined,
        role_orgs: roleOrganizations,
      };

      try {
        const createdUser = await createUser(createPayload);
        invalidateUserQueries(createdUser.username);
        toast.success(
          isServiceAccount
            ? t("service_account_added_successfully")
            : t("user_added_successfully"),
        );
        onSubmitSuccess?.(createdUser, {
          roleOrgIds: roleOrganizations.map(
            (membership) => membership.organization,
          ),
        });
      } catch (error) {
        handleRequestErrors(error);
      }
    }
  };

  const { data: org } = useQuery({
    queryKey: ["organization", organizationId],
    queryFn: query(organizationApi.get, {
      pathParams: { id: organizationId },
    }),
    enabled: !!organizationId,
  });

  useEffect(() => {
    setSelectedGeoOrg(org && org.org_type === "govt" ? org : null);
  }, [org, organizationId]);

  useEffect(() => {
    if (isEditMode && userData?.geo_organization) {
      setSelectedGeoOrg(userData.geo_organization);
    }
  }, [userData, isEditMode]);

  useEffect(() => {
    if (isEditMode || org?.org_type !== "role") {
      return;
    }

    if ((form.getValues("role_orgs") ?? []).length > 0) {
      return;
    }

    form.setValue(
      "role_orgs",
      [
        {
          organization: org.id,
          role: "",
        },
      ],
      { shouldDirty: false },
    );
  }, [form, isEditMode, org]);

  const isSubmitting = updatePending || createPending;
  const selectedUserType = form.watch("user_type");
  const isWizard = !isEditMode && !isServiceAccount;
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  const handleNextWizardStep = async () => {
    if (wizardStep === 1) {
      const ok = await form.trigger([
        "first_name",
        "last_name",
        "user_type",
        "qualification",
        "mpps_code",
        "doctor_medical_council_registration",
        "phone_number",
        "gender",
      ]);
      if (ok) setWizardStep(2);
      return;
    }
    if (wizardStep === 2) {
      const ok = await form.trigger([
        "username",
        "email",
        "password",
        "c_password",
      ]);
      if (ok && !isUsernameTaken) setWizardStep(3);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {isWizard && (
          <ol className="grid grid-cols-3 gap-2 pb-2">
            {[
              { id: 1 as const, label: "1. Identidad" },
              { id: 2 as const, label: "2. Acceso" },
              { id: 3 as const, label: "3. Roles" },
            ].map((item) => {
              const active = wizardStep === item.id;
              const done = wizardStep > item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={item.id > wizardStep}
                    onClick={() => {
                      if (item.id < wizardStep) setWizardStep(item.id);
                    }}
                    className={cn(
                      "w-full rounded-lg border px-2.5 py-2 text-left text-xs sm:text-sm font-medium transition",
                      active
                        ? "border-primary-600 bg-primary-50 text-primary-900 shadow-xs"
                        : done
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 cursor-pointer"
                          : "border-gray-200 bg-white text-gray-400 cursor-not-allowed",
                    )}
                  >
                    {done ? `✓ ${item.label}` : item.label}
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        {(!isWizard || wizardStep === 1) && (
          <>
        {!isEditMode && !isServiceAccount && (
          <UserCedulaLookupField form={form} />
        )}
        <div
          className={cn(
            "grid grid-cols-1 gap-2 items-start",
            careConfig.defaultCountry.code === "VE"
              ? "md:grid-cols-3"
              : "md:grid-cols-4",
          )}
        >
          <FormField
            control={form.control}
            name="prefix"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("prefix")}</FormLabel>
                <Autocomplete
                  {...field}
                  options={NAME_PREFIXES.map((prefix) => ({
                    label: prefix,
                    value: prefix,
                  }))}
                  freeInput
                  value={field.value || ""}
                  onChange={field.onChange}
                  noOptionsMessage=""
                  className="min-w-0"
                  placeholder={t("select_or_type")}
                  inputPlaceholder={t("select_or_type")}
                />
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="first_name"
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel aria-required>{t("first_name")}</FormLabel>
                <FormControl>
                  <Input placeholder={t("first_name")} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="last_name"
            render={({ field }) => (
              <FormItem className="flex-1">
                <FormLabel aria-required>{t("last_name")}</FormLabel>
                <FormControl>
                  <Input placeholder={t("last_name")} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {careConfig.defaultCountry.code !== "VE" && (
            <FormField
              control={form.control}
              name="suffix"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("suffix")}</FormLabel>
                  <Input placeholder={t("suffix")} {...field} />

                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </div>

        {!isServiceAccount && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="user_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tipo de personal</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || "staff"}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccione tipo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="doctor">Médico</SelectItem>
                        <SelectItem value="nurse">Enfermero/a</SelectItem>
                        <SelectItem value="pharmacist">
                          Farmacéutico/a
                        </SelectItem>
                        <SelectItem value="staff">
                          Personal administrativo
                        </SelectItem>
                        <SelectItem value="volunteer">Voluntario</SelectItem>
                        <SelectItem value="administrator">
                          Administrador
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="qualification"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Título / Especialidad</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Ej: Médico Cirujano / Pediatra"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {selectedUserType === "doctor" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="mpps_code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel aria-required>Registro MPPS</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej: MPPS-123456"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="doctor_medical_council_registration"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel aria-required>N° Colegio de Médicos</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Ej: CMT-9876"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}
          </div>
        )}
          </>
        )}

        {(!isWizard || wizardStep === 2) && !isEditMode && (
          <>
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel aria-required>{t("username")}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input
                        placeholder={t("username")}
                        {...field}
                        onFocus={() => setIsUsernameFieldFocused(true)}
                        onBlur={() => setIsUsernameFieldFocused(false)}
                      />
                    </div>
                  </FormControl>

                  <div className={cn(!isUsernameFieldFocused && "hidden")}>
                    <div
                      className="text-small pl-2 text-secondary-500"
                      aria-live="polite"
                    >
                      {(isUsernameChecking || !isUsernameTaken) && (
                        <ValidationHelper
                          isInputEmpty={!field.value}
                          successMessage={t("username_success_message")}
                          validations={[
                            {
                              description: "username_min_length_validation",
                              fulfilled: (field.value || "").length >= 4,
                            },
                            {
                              description: "username_max_length_validation",
                              fulfilled: (field.value || "").length <= 16,
                            },
                            {
                              description: "username_characters_validation",
                              fulfilled: /^[a-z0-9._-]*$/.test(
                                field.value || "",
                              ),
                            },
                            {
                              description: "username_start_end_validation",
                              fulfilled: /^[a-z0-9].*[a-z0-9]$/.test(
                                field.value || "",
                              ),
                            },
                            {
                              description: "username_consecutive_validation",
                              fulfilled: !/(?:[._-]{2,})/.test(
                                field.value || "",
                              ),
                            },
                          ]}
                        />
                      )}
                    </div>
                    <div className="pl-2">
                      {renderUsernameFeedback(usernameInput || "")}
                    </div>
                  </div>
                  <div className={cn(isUsernameFieldFocused && "hidden")}>
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel aria-required>{t("email")}</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder={t("email")} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {!isServiceAccount && (
              <FormField
                control={form.control}
                name="password_setup_method"
                render={({ field }) => (
                  <FormItem className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                    <FormLabel className="text-base font-medium mb-3 block">
                      {t("password_setup_method")}
                    </FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        className="space-y-3"
                      >
                        <div
                          className={cn(
                            "flex items-start space-x-3 rounded-md border p-3",
                            field.value === "immediate"
                              ? "bg-white border-primary"
                              : "bg-transparent  border-gray-200",
                          )}
                        >
                          <RadioGroupItem
                            value="immediate"
                            id="immediate"
                            className="mt-1"
                          />
                          <div className="space-y-1.5">
                            <Label
                              htmlFor="immediate"
                              className="text-base font-medium cursor-pointer flex items-center"
                            >
                              <Lock className="size-4" />
                              {t("set_password_now")}
                            </Label>
                            <p className="text-sm text-gray-500">
                              {t("set_password_now_description")}
                            </p>
                          </div>
                        </div>

                        <div
                          className={cn(
                            "flex items-start space-x-3 rounded-md border p-3",
                            field.value === "email"
                              ? "bg-white border-primary"
                              : "bg-transparent  border-gray-200",
                          )}
                        >
                          <RadioGroupItem
                            value="email"
                            id="email"
                            className="mt-1"
                          />
                          <div className="space-y-1.5">
                            <Label
                              htmlFor="email"
                              className="text-base font-medium cursor-pointer flex items-center"
                            >
                              <Mail className="size-4" />
                              {t("send_email_invitation")}
                            </Label>
                            <p className="text-sm text-gray-500">
                              {t("send_email_invitation_description")}
                            </p>
                          </div>
                        </div>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {form.watch("password_setup_method") === "immediate" &&
              !isServiceAccount && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-start">
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel aria-required>{t("password")}</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <PasswordInput
                              placeholder={t("password")}
                              {...field}
                              onFocus={() => setIsPasswordFieldFocused(true)}
                              onBlur={() => setIsPasswordFieldFocused(false)}
                            />
                          </div>
                        </FormControl>

                        <div
                          className={cn(
                            "text-small pl-2 text-secondary-500",
                            !isPasswordFieldFocused && "hidden",
                          )}
                          aria-live="polite"
                        >
                          <ValidationHelper
                            isInputEmpty={!field.value}
                            successMessage={t("password_success_message")}
                            validations={[
                              {
                                description: "password_length_validation",
                                fulfilled: (field.value || "").length >= 8,
                              },
                              {
                                description: "password_lowercase_validation",
                                fulfilled: /[a-z]/.test(field.value || ""),
                              },
                              {
                                description: "password_uppercase_validation",
                                fulfilled: /[A-Z]/.test(field.value || ""),
                              },
                              {
                                description: "password_number_validation",
                                fulfilled: /\d/.test(field.value || ""),
                              },
                            ]}
                          />
                        </div>

                        <div className={cn(isPasswordFieldFocused && "hidden")}>
                          <FormMessage />
                        </div>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="c_password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel aria-required>
                          {t("confirm_password")}
                        </FormLabel>
                        <FormControl>
                          <PasswordInput
                            placeholder={t("confirm_password")}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
          </>
        )}

        {(!isWizard || wizardStep === 1) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-start">
          <FormField
            control={form.control}
            name="phone_number"
            render={({ field }) => (
              <FormItem>
                <FormLabel aria-required>{t("phone_number")}</FormLabel>
                <FormControl>
                  <PhoneInput
                    placeholder={t("enter_phone_number")}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="gender"
            render={({ field }) => (
              <FormItem>
                <FormLabel aria-required>{t("gender")}</FormLabel>
                <Select
                  {...field}
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger ref={field.ref}>
                      <SelectValue placeholder={t("select_gender")} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {GENDER_TYPES.map((gender) => (
                      <SelectItem key={gender.id} value={gender.id}>
                        {t(`GENDER__${gender.id}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        )}

        {(!isWizard || wizardStep === 3) && (
          <>
        {/* Role org assignments — only shown in create mode */}
        {!isEditMode && (
          <FormField
            control={form.control}
            name="role_orgs"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <RoleOrgAccessEditor
                    value={field.value || []}
                    onChange={(value) =>
                      form.setValue("role_orgs", value, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    disabled={isLoadingUser || isSubmitting}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="geo_organization"
          render={({ field, fieldState }) => (
            <FormItem>
              <FormControl>
                <GovtOrganizationPicker
                  ref={field.ref}
                  aria-invalid={!!fieldState.error}
                  required={false}
                  value={selectedGeoOrg}
                  onChange={(organization) => {
                    setSelectedGeoOrg(organization);
                    form.setValue("geo_organization", organization?.id ?? "", {
                      shouldDirty: true,
                    });
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
          </>
        )}

        {isWizard ? (
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-200">
            {wizardStep > 1 ? (
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
              >
                Anterior
              </Button>
            ) : (
              <div />
            )}

            {wizardStep < 3 ? (
              <Button
                type="button"
                variant="primary"
                disabled={isLoadingUser || isSubmitting}
                onClick={() => void handleNextWizardStep()}
              >
                Siguiente
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                disabled={
                  isLoadingUser || !form.formState.isDirty || isSubmitting
                }
              >
                {isSubmitting ? t("creating") : t("create_user")}
              </Button>
            )}
          </div>
        ) : (
          <Button
            type="submit"
            className="w-full"
            variant="primary"
            disabled={isLoadingUser || !form.formState.isDirty || isSubmitting}
          >
            {isSubmitting
              ? isEditMode
                ? t("updating")
                : t("creating")
              : isEditMode
                ? t("update_user")
                : isServiceAccount
                  ? t("create_service_account")
                  : t("create_user")}
          </Button>
        )}
      </form>
    </Form>
  );
}
