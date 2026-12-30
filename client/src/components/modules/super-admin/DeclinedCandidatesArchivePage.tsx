"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getDeclinedCandidatesArchive,
  getDeclinedCandidateArchiveById,
  type DeclinedCandidateArchiveListItem,
  type DeclinedCandidateArchiveDetail,
} from "@/api/super-admin/declinedCandidatesArchive";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Archive,
  Search,
  RefreshCw,
  Mail,
  IdCard,
  Calendar,
  Eye,
  MessageSquareOff,
} from "lucide-react";
import PaginationComponent from "@/components/modules/division-head/ui/PaginationComponent";

export default function DeclinedCandidatesArchivePage() {
  const [records, setRecords] = useState<DeclinedCandidateArchiveListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<DeclinedCandidateArchiveDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await getDeclinedCandidatesArchive({
        page: currentPage,
        limit: itemsPerPage,
        search: debouncedSearch.trim() || undefined,
      });
      setRecords(res.data);
      setTotalItems(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (error) {
      setFetchError(
        error instanceof Error
          ? error.message
          : "Failed to load declined candidate archives. Please try again.",
      );
      setRecords([]);
      setTotalItems(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, itemsPerPage, debouncedSearch]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const handleView = async (id: string) => {
    setViewingId(id);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const data = await getDeclinedCandidateArchiveById(id);
      setDetail(data);
    } catch (error) {
      setDetailError(
        error instanceof Error ? error.message : "Failed to load archive record.",
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const columns = [
    {
      key: "candidate",
      header: "Candidate",
      render: (item: DeclinedCandidateArchiveListItem) => (
        <div className="space-y-1">
          <div className="font-medium text-gray-900">
            {item.candidateFullName}
          </div>
          <div className="flex items-center text-sm text-gray-500">
            <Mail className="h-3 w-3 mr-1 shrink-0" />
            <span className="truncate">{item.candidateEmail}</span>
          </div>
          <div className="flex items-center text-xs text-gray-400">
            <IdCard className="h-3 w-3 mr-1 shrink-0" />
            <span>{item.candidateNicOrPassport}</span>
          </div>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Declined Reason",
      render: (item: DeclinedCandidateArchiveListItem) => (
        <span className="text-sm text-gray-700 line-clamp-2 max-w-xs">
          {item.declinedReason || "—"}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Archived On",
      render: (item: DeclinedCandidateArchiveListItem) => (
        <div className="flex items-center text-sm text-rose-600">
          <Calendar className="h-3 w-3 mr-1" />
          <span>{formatDate(item.createdAt)}</span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: DeclinedCandidateArchiveListItem) => (
        <Button
          variant="outline"
          size="sm"
          className="gap-2 cursor-pointer border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
          onClick={() => handleView(item.id)}
        >
          <Eye className="h-4 w-4" />
          View
        </Button>
      ),
    },
  ];

  const snapshotCandidate = detail?.candidateSnapshot?.candidate;
  const onboardingWorkflow = detail?.candidateSnapshot?.onboardingWorkflow;
  const loginAccount = detail?.candidateSnapshot?.loginAccount;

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
                fetchRecords();
              }}
              className="shrink-0"
            >
              Try again
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
              Declined Candidates Archive
            </h1>
            <p className="text-gray-600 mt-1">
              Candidates who declined their offer letter — their full profile
              was archived here before the record was permanently removed.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-2 bg-white rounded-lg border border-gray-300">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-rose-500" />
                <span className="text-sm font-medium text-gray-700">
                  {totalItems} record{totalItems !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={fetchRecords}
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
                  placeholder="Search by name, NIC/passport, or email..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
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
              data={records}
              columns={columns}
              loading={isLoading}
              emptyMessage="No declined-candidate archives found."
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

      <Dialog open={!!viewingId} onOpenChange={(open) => !open && setViewingId(null)}>
        <DialogContent className="bg-white max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Archived Candidate Record</DialogTitle>
            <DialogDescription>
              Full snapshot captured at the time this candidate's offer was
              declined and their profile was purged.
            </DialogDescription>
          </DialogHeader>

          {detailLoading && (
            <div className="py-10 text-center text-sm text-gray-500">
              Loading archive record...
            </div>
          )}

          {detailError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {detailError}
            </div>
          )}

          {detail && !detailLoading && (
            <div className="space-y-6">
              <section className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                <div>
                  <span className="text-gray-500">Full Name:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {detail.candidateFullName}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Email:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {detail.candidateEmail}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">NIC/Passport:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {detail.candidateNicOrPassport}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Position Applied For:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {snapshotCandidate?.positionAppliedFor ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Division:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {snapshotCandidate?.divisionCode ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Nationality:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {snapshotCandidate?.nationality ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Archived On:</span>{" "}
                  <span className="font-medium text-gray-900">
                    {formatDate(detail.createdAt)}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Declined By (user id):</span>{" "}
                  <span className="font-medium text-gray-900">
                    {detail.declinedBy}
                  </span>
                </div>
              </section>

              <section>
                <h4 className="text-sm font-semibold text-gray-900 mb-1 flex items-center gap-2">
                  <MessageSquareOff className="h-4 w-4 text-rose-500" />
                  Decline Reason
                </h4>
                <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                  {detail.declinedReason || "—"}
                </p>
              </section>

              {Array.isArray(onboardingWorkflow?.transactions) &&
                onboardingWorkflow.transactions.length > 0 && (
                  <section>
                    <h4 className="text-sm font-semibold text-gray-900 mb-2">
                      Approval Workflow History
                    </h4>
                    <div className="space-y-2">
                      {onboardingWorkflow.transactions.map((tx: any) => (
                        <div
                          key={tx.id}
                          className="text-sm border border-gray-200 rounded-lg p-3 flex items-start justify-between gap-3"
                        >
                          <div>
                            <div className="font-medium text-gray-900">
                              {tx.role} — {tx.action}
                            </div>
                            {tx.comment && (
                              <div className="text-gray-600 mt-0.5">
                                {tx.comment}
                              </div>
                            )}
                          </div>
                          <div className="text-xs text-gray-400 whitespace-nowrap">
                            {formatDate(tx.actedAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

              {loginAccount && (
                <section>
                  <h4 className="text-sm font-semibold text-gray-900 mb-1">
                    Portal Login Account (removed)
                  </h4>
                  <p className="text-sm text-gray-700">
                    {loginAccount.email}
                    {loginAccount.name ? ` — ${loginAccount.name}` : ""}
                  </p>
                </section>
              )}

              <details className="text-sm">
                <summary className="cursor-pointer font-medium text-gray-700">
                  Raw snapshot (JSON)
                </summary>
                <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-gray-900 text-gray-100 text-xs p-3">
                  {JSON.stringify(detail.candidateSnapshot, null, 2)}
                </pre>
              </details>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
