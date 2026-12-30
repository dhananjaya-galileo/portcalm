"use client";

import { useCallback, useRef, useState } from "react";
import { checkZohoLoginHint } from "@/api/auth";

export function useDivisionZohoLoginGate() {
  const [showZohoWarning, setShowZohoWarning] = useState(false);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const gateAction = useCallback(async (email: string, action: () => void) => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      action();
      return;
    }

    try {
      const res = await checkZohoLoginHint(trimmedEmail);
      if (res?.data?.requiresZohoHint) {
        pendingActionRef.current = action;
        setShowZohoWarning(true);
        return;
      }
    } catch {
      // If the hint check fails, do not block login or password reset.
    }

    action();
  }, []);

  const confirmZohoWarning = useCallback(() => {
    setShowZohoWarning(false);
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    action?.();
  }, []);

  const dismissZohoWarning = useCallback((open: boolean) => {
    setShowZohoWarning(open);
    if (!open) {
      pendingActionRef.current = null;
    }
  }, []);

  return {
    showZohoWarning,
    gateAction,
    confirmZohoWarning,
    dismissZohoWarning,
  };
}
