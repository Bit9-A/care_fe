import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import CareIcon from "@/CAREUI/icons/CareIcon";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import mutate from "@/Utils/request/mutate";
import {
  OrgType,
  Organization,
  OrganizationCreate,
  OrganizationUpdate,
} from "@/types/organization/organization";
import organizationApi from "@/types/organization/organizationApi";

import {
  AdminOrganizationFormValues,
  buildOrganizationSubmitPayload,
  createAdminOrganizationFormSchema,
  getAdminOrganizationFormDefaultValues,
} from "./organizationResponsibleForm";

interface Props {
  organizationType: string;
  parentId?: string;
  org?: Organization;
}

export default function AdminOrganizationFormSheet({
  organizationType,
  parentId,
  org,
}: Props) {
  const { t } = useTranslation();

  const isEditMode = !!org;
  const isRoleOrganizationPage = organizationType === OrgType.ROLE;
  const isGovtOrganization = organizationType === OrgType.GOVT;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const formSchema = useMemo(
    () =>
      createAdminOrganizationFormSchema({
        required: t("field_required"),
        invalidCedula: t("invalid_cedula_format"),
        invalidPhone: t("invalid_responsible_phone"),
        invalidEmail: t("invalid_email"),
        maxLength: (max) => t("field_max_length_exceeded", { max }),
      }),
    [t],
  );

  const form = useForm<AdminOrganizationFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: getAdminOrganizationFormDefaultValues(
      organizationType as OrgType,
      isEditMode ? org : undefined,
    ),
  });

  const includeResponsible = useWatch({
    control: form.control,
    name: "include_responsible",
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && !open) {
      form.reset(
        getAdminOrganizationFormDefaultValues(
          organizationType as OrgType,
          isEditMode ? org : undefined,
        ),
      );
    }
    setOpen(nextOpen);
  };

  const invalidateOrganizationQueries = () => {
    queryClient.invalidateQueries({
      queryKey: ["organization"],
    });
    queryClient.invalidateQueries({
      queryKey: ["organizations"],
    });
    queryClient.invalidateQueries({
      queryKey: ["govt-organizations"],
    });
  };

  const { mutate: createOrganization, isPending: isCreating } = useMutation({
    mutationFn: (body: OrganizationCreate) =>
      mutate(organizationApi.create, {
        body,
      })(body),
    onSuccess: () => {
      invalidateOrganizationQueries();
      toast.success(t("organization_created_successfully"));
      setOpen(false);
      form.reset(
        getAdminOrganizationFormDefaultValues(organizationType as OrgType),
      );
    },
  });

  const { mutate: updateOrganization, isPending: isUpdating } = useMutation({
    mutationFn: (body: OrganizationUpdate) =>
      mutate(organizationApi.update, {
        pathParams: { id: org?.id },
        body,
      })(body),
    onSuccess: () => {
      invalidateOrganizationQueries();
      toast.success(t("organizations_updated_successfully"));
      setOpen(false);
    },
  });

  const onSubmit = (values: AdminOrganizationFormValues) => {
    const payload = buildOrganizationSubmitPayload(values, {
      isEditMode,
      hadResponsible: Boolean(org?.responsible),
      parentId,
    });

    if (isEditMode) {
      updateOrganization(payload);
    } else {
      createOrganization(payload as OrganizationCreate);
    }
  };

  const isPending = isCreating || isUpdating;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {isEditMode ? (
          <Button variant="white" size="sm" className="font-semibold">
            {isRoleOrganizationPage ? t("edit_role_organization") : t("edit")}
          </Button>
        ) : (
          <Button className="w-full md:w-auto">
            <CareIcon icon="l-plus" className="mr-2 size-4" />
            {isRoleOrganizationPage
              ? t("create_role_organization")
              : t("add_organization")}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {isRoleOrganizationPage
              ? isEditMode
                ? t("edit_role_organization")
                : t("create_role_organization")
              : isEditMode
                ? t("edit_department_team")
                : t("create_department_team")}
          </SheetTitle>
          <SheetDescription>
            {isRoleOrganizationPage
              ? isEditMode
                ? t("edit_role_organization_description")
                : t("create_role_organization_description")
              : isEditMode
                ? t("edit_department_team_description")
                : t("create_department_team_description")}
          </SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-6 py-4"
          >
            {isRoleOrganizationPage && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <div className="flex items-center gap-2 text-gray-600">
                  <ShieldCheck className="size-4" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    {t("role_organization_record")}
                  </span>
                </div>
                <p className="mt-2 text-sm text-gray-500">
                  {t("role_organization_record_description")}
                </p>
              </div>
            )}

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel aria-required>{t("name")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={
                        isRoleOrganizationPage
                          ? t("enter_role_organization_name")
                          : t("enter_department_team_name")
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel>{t("description")}</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder={
                        isRoleOrganizationPage
                          ? t("enter_role_organization_description")
                          : t("enter_department_team_description")
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {isGovtOrganization && (
              <>
                <Separator />
                <div className="space-y-4">
                  <FormField
                    control={form.control}
                    name="include_responsible"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start justify-between gap-4 rounded-lg border border-gray-200 bg-gray-50/70 p-4">
                        <div className="space-y-1">
                          <FormLabel className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                            <UserCheck className="size-4 text-primary-600" />
                            <span>{t("assign_responsible_person")}</span>
                          </FormLabel>
                          <FormDescription className="text-xs text-gray-500">
                            {t("responsible_person_optional_description")}
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch
                            checked={field.value}
                            onCheckedChange={(checked) => {
                              field.onChange(checked);
                              if (!checked) {
                                if (!org?.responsible) {
                                  form.resetField("responsible");
                                }
                                form.clearErrors("responsible");
                              }
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  {includeResponsible && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <FormField
                        control={form.control}
                        name="responsible.cedula"
                        render={({ field }) => (
                          <FormItem className="space-y-2 sm:col-span-2">
                            <FormLabel aria-required>
                              {t("responsible_cedula")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder={t(
                                  "responsible_cedula_placeholder",
                                )}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="responsible.first_name"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel aria-required>
                              {t("responsible_first_name")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder={t(
                                  "responsible_first_name_placeholder",
                                )}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="responsible.second_name"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel>
                              {t("responsible_second_name")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder={t(
                                  "responsible_second_name_placeholder",
                                )}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="responsible.first_surname"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel aria-required>
                              {t("responsible_first_surname")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder={t(
                                  "responsible_first_surname_placeholder",
                                )}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="responsible.second_surname"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel>
                              {t("responsible_second_surname")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder={t(
                                  "responsible_second_surname_placeholder",
                                )}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="responsible.phone_number"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel aria-required>
                              {t("responsible_phone_number")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                type="tel"
                                placeholder={t(
                                  "responsible_phone_number_placeholder",
                                )}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="responsible.email"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel aria-required>
                              {t("responsible_email")}
                            </FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                type="email"
                                placeholder={t("responsible_email_placeholder")}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={isPending || !form.formState.isDirty}
            >
              {isPending
                ? isEditMode
                  ? t("updating")
                  : t("creating")
                : isRoleOrganizationPage
                  ? isEditMode
                    ? t("update_role_organization")
                    : t("create_role_organization")
                  : isEditMode
                    ? t("update_organization")
                    : t("create_organization")}
            </Button>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
