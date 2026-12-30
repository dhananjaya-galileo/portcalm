"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { setClientServiceApiBases } from "@/api/client-service";

const CLIENT_SERVICE_BASE = "/client-service";

/**
 * Dashboard root the Client Service report views link within. The same views
 * are mounted under /hr-data-analyst, whose layout provides its own root so
 * detail / settings links stay inside that dashboard.
 */
const ClientServiceBasePathContext = createContext<string>(CLIENT_SERVICE_BASE);

export function ClientServiceBasePathProvider({
  basePath = CLIENT_SERVICE_BASE,
  apiBase,
  settingsApiBase,
  children,
}: {
  basePath?: string;
  /**
   * Endpoint root the report API calls use (default: Client Service's own).
   * HRBP / HRBP Head pass /onboarding/hrbp-reports, which returns the same shapes.
   */
  apiBase?: string;
  /** Endpoint root of the aging-alert settings (default: Client Service's own). */
  settingsApiBase?: string;
  children: ReactNode;
}) {
  // Set during render, so the children's first requests already use it. No
  // reset on unmount: Strict Mode's simulated unmount would run it between the
  // children's effect passes and send their refetch to the Client Service
  // endpoints. Every dashboard using these views mounts this provider (Client
  // Service included), so each one sets its own bases on entry.
  setClientServiceApiBases({ api: apiBase, settings: settingsApiBase });

  return (
    <ClientServiceBasePathContext.Provider value={basePath}>
      {children}
    </ClientServiceBasePathContext.Provider>
  );
}

export function useClientServiceBasePath() {
  return useContext(ClientServiceBasePathContext);
}

export function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function humanize(value?: string | null) {
  if (!value) return "—";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function yesNo(value?: boolean | null) {
  if (value === null || value === undefined) return "—";
  return value ? "Yes" : "No";
}

export function useDebouncedValue<T>(value: T, delayMs = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export function PageHeader({
  title,
  description,
  actions,
  viewOnly = true,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  viewOnly?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          {viewOnly && (
            <Badge
              variant="outline"
              className="gap-1 border-blue-200 bg-blue-50 text-blue-700"
            >
              <Eye className="h-3 w-3" /> View only
            </Badge>
          )}
        </div>
        {description && (
          <p className="mt-1 text-sm text-gray-500">{description}</p>
        )}
      </div>
      {actions}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  APPROVED: "bg-green-100 text-green-700 border-green-200",
  CONFIRMED: "bg-green-100 text-green-700 border-green-200",
  IN_PROGRESS: "bg-blue-100 text-blue-700 border-blue-200",
  PROBATION: "bg-amber-100 text-amber-700 border-amber-200",
  PENDING: "bg-amber-100 text-amber-700 border-amber-200",
  REJECTED: "bg-red-100 text-red-700 border-red-200",
};

export function StatusBadge({
  value,
  label,
}: {
  value?: string | null;
  label?: string;
}) {
  if (!value) return <span className="text-gray-400">—</span>;
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        STATUS_STYLES[value] ?? "bg-gray-100 text-gray-700 border-gray-200",
      )}
    >
      {label ?? humanize(value)}
    </Badge>
  );
}

export function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-gray-900">{title}</h2>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {children}
      </dl>
    </section>
  );
}

export function DetailField({
  label,
  value,
}: {
  label: string;
  value?: ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-gray-900">
        {value === null || value === undefined || value === "" ? "—" : value}
      </dd>
    </div>
  );
}

export function RecordList<T>({
  title,
  items,
  renderItem,
  emptyMessage = "No records",
}: {
  title: string;
  items: T[] | undefined | null;
  renderItem: (item: T, index: number) => ReactNode;
  emptyMessage?: string;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold text-gray-900">{title}</h2>
      {!items || items.length === 0 ? (
        <p className="text-sm text-gray-400">{emptyMessage}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item, i) => (
            <div
              key={i}
              className="rounded-lg border border-gray-100 bg-gray-50 p-3"
            >
              {renderItem(item, i)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function InlineFields({
  fields,
}: {
  fields: { label: string; value?: ReactNode }[];
}) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((f) => (
        <div key={f.label}>
          <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">
            {f.label}
          </dt>
          <dd className="mt-0.5 break-words text-sm text-gray-900">
            {f.value === null || f.value === undefined || f.value === ""
              ? "—"
              : f.value}
          </dd>
        </div>
      ))}
    </div>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}
