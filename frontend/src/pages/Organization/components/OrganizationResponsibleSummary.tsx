import { Mail, Phone, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";

import { OrganizationResponsible } from "@/types/organization/organization";

interface OrganizationResponsibleSummaryProps {
  responsible: OrganizationResponsible;
  variant?: "compact" | "detailed";
  className?: string;
}

export function OrganizationResponsibleSummary({
  responsible,
  variant = "compact",
  className,
}: OrganizationResponsibleSummaryProps) {
  const { t } = useTranslation();

  if (variant === "detailed") {
    return (
      <div
        className={cn(
          "rounded-lg border border-gray-200 bg-gray-50/80 p-3.5 sm:p-4",
          className,
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
            <UserCheck className="size-4 text-primary-600" />
            <span>{t("responsible_person")}</span>
          </div>
          <span className="text-sm font-semibold text-gray-900">
            {responsible.full_name}
          </span>
          <Badge variant="secondary" className="text-xs font-medium">
            {responsible.cedula}
          </Badge>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-gray-600">
          <a
            href={`tel:${responsible.phone_number}`}
            className="inline-flex items-center gap-1.5 hover:text-gray-900 hover:underline"
          >
            <Phone className="size-3.5 shrink-0 text-gray-400" />
            <span>{responsible.phone_number}</span>
          </a>
          <a
            href={`mailto:${responsible.email}`}
            className="inline-flex items-center gap-1.5 break-all hover:text-gray-900 hover:underline"
          >
            <Mail className="size-3.5 shrink-0 text-gray-400" />
            <span>{responsible.email}</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-gray-600",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-1 font-medium text-gray-500">
          <UserCheck className="size-3.5 shrink-0 text-primary-600" />
          <span>{t("responsible_person")}</span>
        </span>
        <span className="font-semibold text-gray-900">
          {responsible.full_name}
        </span>
        <Badge variant="outline" className="px-1.5 py-0 text-xs font-normal">
          {responsible.cedula}
        </Badge>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-600">
        <span className="inline-flex items-center gap-1">
          <Phone className="size-3 shrink-0 text-gray-400" />
          <span>{responsible.phone_number}</span>
        </span>
        <span className="inline-flex items-center gap-1 break-all">
          <Mail className="size-3 shrink-0 text-gray-400" />
          <span>{responsible.email}</span>
        </span>
      </div>
    </div>
  );
}
