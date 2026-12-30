"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { CalendarDays, ChevronRight, Loader2, Search, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";
import { DependantStatusFilter, listDependantOnboarding } from "@/api/dependant-onboarding";
import { formatDateSafe } from "@/utils/date-format";

interface Props {
  status: DependantStatusFilter;
  basePath: string;
  emptyMessage?: string;
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
  CANCELLED: "bg-gray-100 text-gray-800",
};

const RELATION_COLORS: Record<string, string> = {
  SPOUSE: "bg-pink-50 text-pink-700 border-pink-200",
  CHILDREN: "bg-blue-50 text-blue-700 border-blue-200",
  DEPENDENT: "bg-purple-50 text-purple-700 border-purple-200",
};

const RELATION_LABEL: Record<string, string> = {
  SPOUSE: "Spouse",
  CHILDREN: "Child",
  DEPENDENT: "Dependent",
};

const STEP_ROLE: Record<number, string> = {
  0: "Division ER",
  1: "Division Head",
  2: "Visa Reviewer",
  3: "Visa Approver",
  4: "Visa Team Head",
  5: "Senior Manager HR",
  6: "Visa Team",
};

function fmt(date?: string | null) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function DependantOnboardingListPageContent({ status, basePath, emptyMessage }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [forms, setForms] = useState<any[]>([]);
  const [total, setTotal] = useState(0);

  // Filters live in the URL query string (not component state) so they
  // survive navigating to a form's detail page and back.
  const { get, getNumber, setParams } = useUrlFilters();
  const page = getNumber("page", 1);
  const search = get("search", "");
  const limit = 20;

  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  const setPage = (v: number) => setParams({ page: v }, { resetPage: false });
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setParams({ search: value });
    }, 350);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listDependantOnboarding({ status, search, page, limit });
      setForms(res?.data?.forms ?? []);
      setTotal(res?.data?.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="p-4 md:p-6 space-y-5">
      {/* Page header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 capitalize">
            Dependant Onboarding
          </h1>
          <p className="text-sm text-gray-500 mt-0.5 capitalize">
            {status} review{total > 0 ? ` · ${total} record${total > 1 ? "s" : ""}` : ""}
          </p>
        </div>
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search by name..."
            className="pl-8"
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      ) : forms.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
            <User className="h-6 w-6 text-gray-400" />
          </div>
          <p className="text-sm font-medium text-gray-600">No records found</p>
          <p className="text-xs text-gray-400 mt-1">{emptyMessage ?? "No dependant onboarding records for this filter."}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {forms.map((form) => {
            const dependants: any[] = form.employee?.visaImmigration ?? [];
            const lastTx = form.transactions?.[form.transactions.length - 1];
            const currentRole = STEP_ROLE[form.currentStepOrder] ?? `Step ${form.currentStepOrder}`;

            return (
              <div
                key={form.id}
                className="bg-white border border-gray-200 rounded-xl overflow-hidden cursor-pointer hover:border-gray-300 hover:shadow-md transition-all group"
                onClick={() => router.push(`${basePath}/${form.id}`)}
              >
                {/* Card header */}
                <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-gray-100">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900 text-base truncate">
                        {form.candidateName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                      <span className="font-medium text-gray-700">{currentRole}</span>
                      <span className="text-gray-300">·</span>
                      <span>{dependants.length} dependant{dependants.length !== 1 ? "s" : ""}</span>
                      {lastTx && (
                        <>
                          <span className="text-gray-300">·</span>
                          <CalendarDays className="h-3 w-3" />
                          <span>{fmt(lastTx.actedAt)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Badge className={`text-xs font-medium ${STATUS_COLORS[form.status] ?? "bg-gray-100 text-gray-800"}`}>
                      {form.status.replace("_", " ")}
                    </Badge>
                    <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                  </div>
                </div>

                {/* Dependants grid */}
                {dependants.length > 0 && (
                  <div className="px-5 py-4 bg-gray-50/50 grid gap-3 sm:grid-cols-2">
                    {dependants.map((dep: any) => {
                      const relColor = RELATION_COLORS[dep.relationWithCandidate] ?? "bg-gray-50 text-gray-700 border-gray-200";
                      return (
                        <div
                          key={dep.id}
                          className="bg-white rounded-lg border border-gray-100 px-4 py-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-gray-900 text-sm truncate">
                              {dep.passportFullName}
                            </span>
                            <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${relColor} shrink-0`}>
                              {RELATION_LABEL[dep.relationWithCandidate] ?? dep.relationWithCandidate}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                            <div>
                              <span className="text-gray-400">Passport</span>
                              <p className="text-gray-700 font-medium mt-0.5">{dep.passportNumber ?? "—"}</p>
                            </div>
                            <div>
                              <span className="text-gray-400">Nationality</span>
                              <p className="text-gray-700 font-medium mt-0.5">{dep.passportNationality ?? "—"}</p>
                            </div>
                            <div>
                              <span className="text-gray-400">Date of Birth</span>
                              <p className="text-gray-700 font-medium mt-0.5">{formatDateSafe(dep.dateOfBirth, "dd MMM yyyy")}</p>
                            </div>
                            <div>
                              <span className="text-gray-400">Passport Expiry</span>
                              <p className="text-gray-700 font-medium mt-0.5">{fmt(dep.passportDateExpiry)}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Latest transaction bar */}
                {lastTx && (
                  <div className="flex items-center justify-between gap-4 px-5 py-2.5 border-t border-gray-100 bg-white">
                    <span className="text-xs text-gray-500">
                      Last action:{" "}
                      <span className="font-medium text-gray-700">
                        {lastTx.role.replace(/_/g, " ")}
                      </span>
                      {" — "}
                      <span className={lastTx.action === "APPROVED" ? "text-green-600" : lastTx.action === "RETURNED" ? "text-orange-600" : lastTx.action === "REJECTED" ? "text-red-600" : "text-gray-600"}>
                        {lastTx.action}
                      </span>
                      {lastTx.comment && (
                        <span className="text-gray-400 ml-1.5 italic">"{lastTx.comment}"</span>
                      )}
                    </span>
                    <span className="text-xs text-gray-400 whitespace-nowrap shrink-0">
                      {fmt(lastTx.actedAt)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {total > limit && (
        <PaginationComponent
          currentPage={page}
          totalPages={Math.ceil(total / limit)}
          itemsPerPage={limit}
          totalItems={total}
          onPageChange={setPage}
          onItemsPerPageChange={() => {}}
        />
      )}
    </div>
  );
}

export default function DependantOnboardingListPage(props: Props) {
  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <DependantOnboardingListPageContent {...props} />
    </Suspense>
  );
}
