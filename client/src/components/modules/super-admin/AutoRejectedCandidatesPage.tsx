"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getAutoRejectedCandidates,
  reopenAutoRejectedCandidate,
  type AutoRejectedCandidate,
} from "@/api/super-admin";
import { restoreCandidate } from "@/api/candidates";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  UserMinus,
  Search,
  RefreshCw,
  Building,
  Mail,
  Calendar,
  Phone,
  RotateCcw,
} from "lucide-react";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

export default function AutoRejectedCandidatesPage() {
  const [candidates, setCandidates] = useState<AutoRejectedCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "REJECTED" | "CANCELLED">("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [reopenError, setReopenError] = useState<string | null>(null);

  const fetchCandidates = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await getAutoRejectedCandidates({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter,
      });
      setCandidates(res.data);
      setTotalItems(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (error) {
      setFetchError(
        error instanceof Error
          ? error.message
          : "Failed to load rejected candidates. Please try again."
      );
      setCandidates([]);
      setTotalItems(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, itemsPerPage, debouncedSearch, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const handleReopen = async (formId: string, status: "REJECTED" | "CANCELLED") => {
    setReopeningId(formId);
    setReopenError(null);
    try {
      if (status === "CANCELLED") {
        await restoreCandidate(formId);
      } else {
        await reopenAutoRejectedCandidate(formId);
      }
      fetchCandidates();
    } catch (error) {
      setReopenError(
        error instanceof Error ? error.message : "Failed to reopen form."
      );
    } finally {
      setReopeningId(null);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const columns = [
    {
      key: "candidate",
      header: "Candidate",
      render: (item: AutoRejectedCandidate) => (
        <div className="space-y-1">
          <div className="font-medium text-gray-900">{item.candidateName}</div>
          {item.email && (
            <div className="flex items-center text-sm text-gray-500">
              <Mail className="h-3 w-3 mr-1 shrink-0" />
              <span className="truncate">{item.email}</span>
            </div>
          )}
          {item.contactNumber && (
            <div className="flex items-center text-xs text-gray-400">
              <Phone className="h-3 w-3 mr-1 shrink-0" />
              <span>{item.contactNumber}</span>
            </div>
          )}
          {item.employeeId && (
            <div className="text-xs text-gray-400">ID: {item.employeeId}</div>
          )}
        </div>
      ),
    },
    {
      key: "position",
      header: "Position & Type",
      render: (item: AutoRejectedCandidate) => (
        <div className="space-y-2">
          <div className="font-medium text-gray-900">{item.designation ?? "—"}</div>
          {item.employmentType && (
            <Badge variant="outline" className="text-xs font-normal bg-blue-50 text-blue-700 border-blue-200">
              {item.employmentType.charAt(0) + item.employmentType.slice(1).toLowerCase()}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "division",
      header: "Division",
      render: (item: AutoRejectedCandidate) => (
        <div className="space-y-1">
          {item.divisionCode ? (
            <div className="flex items-center text-sm text-gray-700">
              <Building className="h-3 w-3 mr-1" />
              <span>{item.divisionCode}</span>
            </div>
          ) : (
            <span className="text-gray-400">—</span>
          )}
          {item.subdivisionCode && (
            <div className="text-xs text-gray-500">{item.subdivisionCode}</div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (item: AutoRejectedCandidate) =>
        item.status === "CANCELLED" ? (
          <Badge variant="outline" className="text-xs font-normal bg-slate-50 text-slate-700 border-slate-200">
            Cancelled
          </Badge>
        ) : (
          <Badge variant="outline" className="text-xs font-normal bg-rose-50 text-rose-700 border-rose-200">
            Rejected
          </Badge>
        ),
    },
    {
      key: "rejectedAt",
      header: "Date",
      render: (item: AutoRejectedCandidate) => (
        <div className="flex items-center text-sm text-rose-600">
          <Calendar className="h-3 w-3 mr-1" />
          <span>{formatDate(item.rejectedAt)}</span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: AutoRejectedCandidate) => (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 cursor-pointer border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
              disabled={reopeningId === item.formId}
            >
              <RotateCcw className="h-4 w-4" />
              {reopeningId === item.formId ? "Reopening..." : "Reopen"}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="bg-white">
            <AlertDialogHeader>
              <AlertDialogTitle>Reopen Candidate Form</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to reopen the form for{" "}
                <span className="font-semibold">{item.candidateName}</span>?
                The form status will be set back to{" "}
                <span className="font-semibold">In Progress</span> and the
                candidate will be able to respond to the{" "}
                {item.status === "CANCELLED" ? "application" : "offer letter"} again.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                onClick={() => handleReopen(item.formId, item.status)}
              >
                Reopen
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 w-full min-w-0 max-w-full">
      <div className="mx-auto max-w-7xl w-full min-w-0 p-4 md:p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-3">
            <span>{fetchError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFetchError(null);
                fetchCandidates();
              }}
              className="shrink-0"
            >
              Try again
            </Button>
          </div>
        )}
        {reopenError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-3">
            <span>{reopenError}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setReopenError(null)}
              className="shrink-0 text-rose-700"
            >
              Dismiss
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
              {statusFilter === "CANCELLED"
                ? "Cancelled Candidates"
                : statusFilter === "REJECTED"
                  ? "Rejected Candidates"
                  : "Cancelled & Rejected Candidates"}
            </h1>
            <p className="text-gray-600 mt-1">
              {statusFilter === "CANCELLED"
                ? "Candidates whose application was cancelled or withdrawn."
                : statusFilter === "REJECTED"
                  ? "Local candidates whose offer letter was rejected."
                  : "Candidates whose offer letter was rejected, or whose application was cancelled or withdrawn."}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-2 bg-white rounded-lg border border-gray-300">
              <div className="flex items-center gap-2">
                <UserMinus className="h-4 w-4 text-rose-500" />
                <span className="text-sm font-medium text-gray-700">
                  {totalItems} candidate{totalItems !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={fetchCandidates}
              disabled={isLoading}
              className="gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
              {isLoading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </div>

        <Card className="bg-white border border-gray-200">
          <CardContent className="p-6">
            <div className="flex flex-wrap items-end gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, email, or NIC/passport..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Status</span>
                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v as "ALL" | "REJECTED" | "CANCELLED")}
                >
                  <SelectTrigger className="h-10 w-36 border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    <SelectItem value="REJECTED">Rejected</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Rows per page</span>
                <Select
                  value={String(itemsPerPage)}
                  onValueChange={(v) => {
                    setItemsPerPage(Number(v));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-32 border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[5, 10, 20, 50].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} / page
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border border-gray-200 w-full min-w-0 overflow-hidden">
          <CardContent className="p-0 w-full min-w-0 overflow-hidden">
            <ReusableTable
              data={candidates}
              columns={columns}
              loading={isLoading}
              emptyMessage={
                statusFilter === "CANCELLED"
                  ? "No cancelled candidates found."
                  : statusFilter === "REJECTED"
                    ? "No rejected candidates found."
                    : "No cancelled or rejected candidates found."
              }
              hoverEffect
              striped
            />
            {!isLoading && totalItems > 0 && (
              <PaginationComponent
                currentPage={currentPage}
                totalPages={Math.max(1, totalPages)}
                totalItems={totalItems}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(v) => {
                  setItemsPerPage(v);
                  setCurrentPage(1);
                }}
                itemsPerPageOptions={[5, 10, 20, 50]}
                showItemsPerPage
                showInfo
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
