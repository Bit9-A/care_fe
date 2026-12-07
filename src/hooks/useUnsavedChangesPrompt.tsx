import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import ConfirmActionDialog from "@/components/Common/ConfirmActionDialog";

/**
 * Intercepts in-app navigation when `when` is true and renders a styled
 * AlertDialog instead of the native browser `window.confirm` alert.
 */
export function useUnsavedChangesPrompt(when: boolean, message?: string) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const bypassRef = useRef(false);
  const currentUrlRef = useRef(
    typeof window !== "undefined" ? window.location.href : "",
  );
  const pendingNavigationRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!when) {
      setOpen(false);
      pendingNavigationRef.current = null;
      return;
    }

    currentUrlRef.current = window.location.href;
    const origPushState = window.history.pushState.bind(window.history);

    window.history.pushState = (
      data: unknown,
      unused: string,
      url?: string | URL | null,
    ) => {
      if (bypassRef.current) {
        origPushState(data, unused, url);
        return;
      }
      const nextUrl = url ? new URL(String(url), window.location.href).href : "";
      if (!nextUrl || nextUrl === window.location.href) {
        origPushState(data, unused, url);
        return;
      }
      pendingNavigationRef.current = () => {
        origPushState(data, unused, url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      };
      setOpen(true);
    };

    const handlePopState = () => {
      if (bypassRef.current) return;
      if (window.location.href === currentUrlRef.current) return;

      bypassRef.current = true;
      origPushState(null, "", currentUrlRef.current);
      bypassRef.current = false;

      pendingNavigationRef.current = () => {
        window.history.back();
      };
      setOpen(true);
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.history.pushState = origPushState;
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [when]);

  const handleConfirm = useCallback(() => {
    const action = pendingNavigationRef.current;
    pendingNavigationRef.current = null;
    setOpen(false);
    if (!action) return;
    bypassRef.current = true;
    try {
      action();
    } finally {
      window.setTimeout(() => {
        bypassRef.current = false;
      }, 0);
    }
  }, []);

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      pendingNavigationRef.current = null;
    }
    setOpen(nextOpen);
  }, []);

  const unsavedChangesDialog = (
    <ConfirmActionDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t("unsaved_changes")}
      description={
        message || t("you_have_unsaved_changes_what_would_you_like_to_do")
      }
      cancelText={t("continue_editing")}
      confirmText={t("discard")}
      variant="destructive"
      onConfirm={handleConfirm}
    />
  );

  return { unsavedChangesDialog };
}
