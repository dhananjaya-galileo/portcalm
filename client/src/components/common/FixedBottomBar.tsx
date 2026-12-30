"use client";

import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

interface FixedBottomBarProps {
  children: React.ReactNode;
  className?: string;
}

export function FixedBottomBar({ children, className }: FixedBottomBarProps) {
  const { state, isMobile } = useSidebar();
  const sidebarOffset =
    !isMobile && state === "expanded" ? "var(--sidebar-width)" : "0px";

  return (
    <div
      className={cn(
        "fixed bottom-0 right-0 z-40 bg-white border-t border-gray-200 shadow-lg transition-[left] duration-200 ease-linear",
        className
      )}
      style={{ left: sidebarOffset }}
    >
      {children}
    </div>
  );
}
