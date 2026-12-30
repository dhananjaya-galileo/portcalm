"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Filter, Loader2, Sparkles } from "lucide-react";

type ApplyFiltersButtonProps = {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  fullWidth?: boolean;
};

export default function ApplyFiltersButton({
  onClick,
  disabled = false,
  loading = false,
  className,
  fullWidth = false,
}: ApplyFiltersButtonProps) {
  return (
    <Button
      type="button"
      disabled={disabled || loading}
      onClick={onClick}
      className={cn(
        "group relative h-10 overflow-hidden rounded-lg border-0 px-5 text-sm font-semibold text-white shadow-md",
        "bg-linear-to-r from-blue-600 via-blue-600 to-indigo-600",
        "hover:from-blue-700 hover:via-blue-700 hover:to-indigo-700 hover:shadow-lg hover:-translate-y-px",
        "active:translate-y-0 active:shadow-md",
        "focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:ring-offset-2",
        "disabled:pointer-events-none disabled:opacity-55 disabled:translate-y-0",
        fullWidth && "w-full",
        className,
      )}
    >
      <span
        className="pointer-events-none absolute inset-0 bg-linear-to-r from-white/0 via-white/15 to-white/0 opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
      ) : (
        <Filter className="h-4 w-4 shrink-0" aria-hidden />
      )}
      <span>{loading ? "Applying…" : "Apply Filters"}</span>
      {!loading && (
        <Sparkles
          className="h-3.5 w-3.5 shrink-0 opacity-70 transition group-hover:opacity-100"
          aria-hidden
        />
      )}
    </Button>
  );
}
