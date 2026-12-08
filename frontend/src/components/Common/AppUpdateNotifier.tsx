import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useAppVersion } from "@/hooks/useAppVersion";
import { checkAndClearAppUpdatedFlag } from "@/lib/appVersion";

/**
 * Component that handles app update notifications.
 *
 * - On mount: clears the post-update flag silently
 * - When pendingUpdate is set: shows persistent toast with update action
 *
 * This should be rendered once in App.tsx inside QueryClientProvider.
 */
export function AppUpdateNotifier() {
  const { t } = useTranslation();
  const { pendingUpdate, updateApp } = useAppVersion();
  const hasShownUpdateToast = useRef(false);

  // Clear post-update flag without showing the "latest version of CARE" toast
  useEffect(() => {
    checkAndClearAppUpdatedFlag();
  }, []);

  // Show update available toast when pending update is detected
  useEffect(() => {
    if (pendingUpdate && !hasShownUpdateToast.current) {
      hasShownUpdateToast.current = true;
      toast(t("software_update"), {
        id: "app-update-available",
        description: t("a_new_version_of_care_is_available"),
        duration: Infinity,
        action: {
          label: t("update"),
          onClick: updateApp,
        },
      });
    }
  }, [pendingUpdate, updateApp, t]);

  return null;
}
