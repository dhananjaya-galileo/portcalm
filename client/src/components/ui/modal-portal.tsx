"use client";

import { createPortal } from "react-dom";

/**
 * Renders modal content into document.body so it appears above the sidebar
 * and other layout elements. Fixes the issue where modals appeared behind
 * the sidebar due to stacking context.
 */
export function ModalPortal({ children }: { children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
