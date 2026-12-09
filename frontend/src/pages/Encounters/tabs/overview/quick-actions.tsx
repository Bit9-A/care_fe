import { Activity, FileText, HeartPulse, Stethoscope } from "lucide-react";
import { Link } from "raviger";
import React from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import {
  AllergyIcon,
  HealthWorkerIcon,
  MedicineIcon,
  TestTubeIcon,
} from "@/CAREUI/icons/CustomIcons";

import { isEncounterTabEnabled } from "@/Utils/encounterTabs";
import { ShortcutBadge } from "@/Utils/keyboardShortcutComponents";

import { FormDialog } from "./FormsDialog";

export const QuickActions = (props: React.ComponentProps<"div">) => {
  const { t } = useTranslation();

  return (
    <div
      {...props}
      className={cn(
        "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3",
        props.className,
      )}
    >
      {isEncounterTabEnabled("observations") && (
        <QuickAction
          icon={<Activity className="text-sky-700 size-7" />}
          title={t("observations")}
          href={`observations`}
        />
      )}
      {isEncounterTabEnabled("medicines") && (
        <QuickAction
          icon={<MedicineIcon className="text-blue-800 size-8" />}
          title={t("add_medication")}
          href={`questionnaire/medication_request`}
          actionId="add-medication-request"
        />
      )}
      <QuickAction
        icon={<AllergyIcon className="text-red-700" />}
        title={t("allergy")}
        actionId="add-allergy"
        href={`questionnaire/allergy_intolerance`}
      />
      {isEncounterTabEnabled("notes") && (
        <QuickAction
          icon={<FileText className="text-emerald-700 size-7" />}
          title={t("notes")}
          href={`notes`}
        />
      )}
      {isEncounterTabEnabled("service_requests") && (
        <QuickAction
          icon={<TestTubeIcon className="text-pink-700 size-8" />}
          title={t("service_request")}
          actionId="add-service-request"
          href={`questionnaire/service_request`}
        />
      )}
      <QuickAction
        icon={<HeartPulse className="text-orange-700 size-8" />}
        title={t("add_symptom")}
        href={`questionnaire/symptom`}
        actionId="add-symptoms"
        hidden
      />
      <QuickAction
        icon={<Stethoscope className="text-purple-700 size-8" />}
        title={t("add_diagnosis")}
        href={`questionnaire/diagnosis`}
        actionId="add-diagnosis"
        hidden
      />
      {isEncounterTabEnabled("responses") && (
        <FormDialog
          subjectType="encounter"
          trigger={
            <QuickAction
              icon={<HealthWorkerIcon className="text-teal-700" />}
              title={t("forms")}
              actionId="add-questionnaire"
            />
          }
        />
      )}
    </div>
  );
};

export function QuickAction({
  icon,
  title,
  actionId,
  href,
  basePath,
  onClick,
  hidden,
  layout = "vertical",
  ...props
}: {
  icon: React.ReactNode;
  title: string;
  /** `horizontal` is for narrow containers where stacking the icon looks cramped. */
  layout?: "vertical" | "horizontal";
  actionId?: string;
  href?: string;
  basePath?: string;
  onClick?: () => void;
  hidden?: boolean;
} & React.ComponentProps<"button">) {
  const className = cn(
    "group flex min-h-[68px] flex-1 flex-row items-center gap-3.5 rounded-xl border-2 border-slate-200 bg-white p-3.5 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-all duration-150 hover:border-sky-600/60 hover:bg-sky-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600",
    layout === "vertical" && "md:flex-col md:gap-2.5 md:p-4 md:text-center",
    hidden && "hidden",
  );

  if (href) {
    return (
      <Link basePath={basePath} href={href} className={className}>
        <QuickActionContent icon={icon} title={title} actionId={actionId} />
      </Link>
    );
  }

  return (
    <button className={className} {...props} onClick={onClick}>
      <QuickActionContent icon={icon} title={title} actionId={actionId} />
    </button>
  );
}

const QuickActionContent = ({
  icon,
  title,
  actionId,
}: {
  icon: React.ReactNode;
  title: string;
  actionId?: string;
}) => {
  return (
    <>
      <div className="relative flex items-center justify-center">
        {actionId && <ShortcutBadge actionId={actionId} position="top-right" />}
        <div className="flex items-center rounded-xl bg-slate-50 p-2.5 transition-colors group-hover:bg-[#3a9bd0]/10 md:p-3">
          {icon}
        </div>
      </div>
      <div className="flex items-center justify-center">
        <span className="text-base font-semibold leading-snug text-slate-900">
          {title}
        </span>
      </div>
    </>
  );
};
