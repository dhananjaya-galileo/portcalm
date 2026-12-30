"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  Upload,
  FileText,
  Search,
  Filter,
  CheckCircle2,
  X,
  RefreshCw,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import toast from "react-hot-toast";
import {
  getDieBatchEmployees,
  uploadEmployeeDependantLeCoverLetter,
  generateInvitationLetterForEmployeeDependant,
  uploadEmployeeDependantLePayment,
} from "@/api/visa-head";
import PaginationComponent from "../ui/PaginationComponent";
import { LePaymentUploadDialog } from "@/components/modules/visa/visa-team/LePaymentUploadDialog";
import { LeCoverLetterUploadDialog } from "@/components/modules/visa/visa-team/LeCoverLetterUploadDialog";

const PAGE_SIZE_OPTIONS = [5, 10, 15, 25];
const DEFAULT_PAGE_SIZE = 10;

interface VisaImmigration {
  id: string;
  candidateId: string;
  relationWithCandidate: string;
  passportNumber: string;
  passportFullName: string;
  passportNationality: string;
  passportPlaceIssued: string;
  passportDateIssued: string | null;
  passportDateExpiry: string | null;
  hasLeConfirmationLetter?: boolean;
  hasLePaymentSlip?: boolean;
  hasLeCoverLetter?: boolean;
  hasPcecCoverLetter?: boolean;
}

interface DieEmployee {
  id?: string;
  dieRequestCandidateId: string;
  fullName?: string | null;
  employeeId?: string | null;
  nicOrPassport?: string | null;
  nationality?: string | null;
  email?: string | null;
  designation?: { title?: string } | null;
  visaImmigration?: VisaImmigration[] | null;
  [key: string]: unknown;
}

const getInitials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("");

interface Props {
  batchId: string;
  readOnly?: boolean;
  refreshKey?: number;
}

export default function DieDependantBatchPage({ batchId, readOnly = false, refreshKey }: Props) {
  const [employees, setEmployees] = useState<DieEmployee[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [generatingInviteId, setGeneratingInviteId] = useState<string | null>(null);
  const [leCoverLetterEmpDep, setLeCoverLetterEmpDep] = useState<{ employeeId: string; visaImmigrationId: string; name?: string } | null>(null);
  const [lePaymentEmpDep, setLePaymentEmpDep] = useState<{ visaImmigrationId: string; name?: string } | null>(null);
  const [search, setSearch] = useState("");
  const [nationalityFilter, setNationalityFilter] = useState("all");

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDieBatchEmployees(batchId, page, limit);
      const raw =
        res && typeof res === "object" && "data" in res
          ? (res as { data?: { employees?: DieEmployee[]; totalCount?: number } }).data
          : null;
      setEmployees(Array.isArray(raw?.employees) ? raw!.employees! : []);
      setTotalCount(raw?.totalCount ?? 0);
    } catch {
      setEmployees([]);
      setTotalCount(0);
      toast.error("Failed to load batch employees");
    } finally {
      setLoading(false);
    }
  }, [batchId, page, limit, refreshKey]);

  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);
  useEffect(() => { setPage(1); }, [search, nationalityFilter]);

  const availableNationalities = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => e.nationality && set.add(e.nationality));
    return Array.from(set).sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    let list = employees;
    const searchLower = search.toLowerCase().trim();
    if (searchLower) {
      list = list.filter(
        (e) =>
          (e.fullName ?? "").toLowerCase().includes(searchLower) ||
          (e.employeeId ?? "").toLowerCase().includes(searchLower) ||
          (e.nicOrPassport ?? "").toLowerCase().includes(searchLower) ||
          (e.email ?? "").toLowerCase().includes(searchLower),
      );
    }
    if (nationalityFilter !== "all") {
      list = list.filter((e) => e.nationality === nationalityFilter);
    }
    return list;
  }, [employees, search, nationalityFilter]);

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const activeFiltersCount = (search ? 1 : 0) + (nationalityFilter !== "all" ? 1 : 0);

  const clearFilters = () => {
    setSearch("");
    setNationalityFilter("all");
    setPage(1);
  };

  return (
    <div className="space-y-6 bg-white">
      <Card className="border border-slate-200 shadow-sm rounded-xl overflow-hidden">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 to-slate-50/80 px-6 py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Batch Dependants</h2>
            </div>
            <Button variant="outline" size="sm" onClick={fetchEmployees} disabled={loading} className="gap-2 shrink-0">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Search by name, email, employee ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-64 pl-9 border-slate-200"
              />
            </div>
            <Select value={nationalityFilter} onValueChange={setNationalityFilter}>
              <SelectTrigger className="h-9 w-40 border-slate-200">
                <Filter className="h-3.5 w-3.5 text-slate-500 mr-1.5" />
                <SelectValue placeholder="Nationality" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All nationalities</SelectItem>
                {availableNationalities.map((n) => (
                  <SelectItem key={n} value={n}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeFiltersCount > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 text-slate-600">
                <X className="h-4 w-4 mr-1" />Clear filters ({activeFiltersCount})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
            </div>
          ) : (
            <>
              {filteredEmployees.length === 0 ? (
                <div className="p-12 flex flex-col items-center justify-center text-center">
                  <Users className="h-12 w-12 text-slate-300 mb-3" />
                  <p className="text-sm text-gray-600">No dependants in this batch.</p>
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-[40px_minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 px-4 py-3 border-b border-gray-200 text-sm font-medium text-gray-700 bg-slate-50/80">
                    <div className="text-gray-500">S.No</div>
                    <div>Dependant</div>
                    <div>Employee</div>
                    <div>Nationality</div>
                    <div>PCEC Cover Letter</div>
                    <div>LE Cover Letter</div>
                  </div>
                  {filteredEmployees.flatMap((item) =>
                    (item.visaImmigration ?? []).map((dep, di) => (
                      <div key={dep.id} className="grid grid-cols-[40px_minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 px-4 py-3 items-center border-b border-slate-100 last:border-0 hover:bg-slate-50/50">
                        <div className="text-sm text-slate-400 font-mono">{di + 1}</div>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 border border-purple-100">
                            <AvatarFallback className="bg-purple-50 text-purple-600 text-xs font-medium">
                              {getInitials(dep.passportFullName ?? "")}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium text-gray-900 text-sm">{dep.passportFullName || "—"}</div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-xs text-purple-600 bg-purple-50 border border-purple-200 rounded-full px-2 py-0.5 capitalize">
                                {dep.relationWithCandidate?.toLowerCase() ?? "—"}
                              </span>
                              <span className="text-xs text-slate-400 font-mono">{dep.passportNumber || ""}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Avatar className="h-7 w-7 border border-slate-200">
                            <AvatarFallback className="bg-slate-100 text-slate-500 text-xs">
                              {getInitials(item.fullName ?? "")}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="text-sm text-gray-800 font-medium">{item.fullName ?? "—"}</div>
                            <div className="text-xs text-gray-400 font-mono">{item.employeeId ?? ""}</div>
                          </div>
                        </div>
                        <div className="text-sm text-gray-600">{dep.passportNationality || "—"}</div>
                        <div>
                          {dep.hasPcecCoverLetter ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Uploaded
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600 border-amber-300 bg-amber-50">Pending</Badge>
                          )}
                        </div>
                        <div className="flex flex-col gap-1.5">
                          {dep.hasLeCoverLetter ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-200">
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Uploaded
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600 border-amber-300 bg-amber-50">Pending</Badge>
                          )}
                          {!readOnly && !dep.hasLeCoverLetter && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLeCoverLetterEmpDep({ employeeId: item.id ?? "", visaImmigrationId: dep.id, name: dep.passportFullName ?? undefined });
                              }}
                              className="gap-1 h-7 px-2 text-xs text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-100"
                            >
                              <Upload className="h-3 w-3" />Upload
                            </Button>
                          )}
                          {!readOnly && dep.hasLeCoverLetter && !dep.hasLeConfirmationLetter && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={generatingInviteId === dep.id}
                              onClick={async (e) => {
                                e.stopPropagation();
                                setGeneratingInviteId(dep.id);
                                try {
                                  const res = await generateInvitationLetterForEmployeeDependant(batchId, dep.id);
                                  if (res.success) {
                                    toast.success("Invitation letter generated");
                                    fetchEmployees();
                                  } else {
                                    toast.error(res.message ?? "Failed to generate");
                                  }
                                } catch {
                                  toast.error("Failed to generate invitation letter");
                                } finally {
                                  setGeneratingInviteId(null);
                                }
                              }}
                              className="gap-1 h-7 px-2 text-xs text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100"
                            >
                              {generatingInviteId === dep.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <FileText className="h-3 w-3" />
                              )}
                              Generate Invitation
                            </Button>
                          )}
                          {!readOnly && dep.hasLeConfirmationLetter && !dep.hasLePaymentSlip && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLePaymentEmpDep({ visaImmigrationId: dep.id, name: dep.passportFullName ?? undefined });
                              }}
                              className="gap-1 h-7 px-2 text-xs text-amber-700 border-amber-200 bg-amber-50 hover:bg-amber-100"
                            >
                              <Upload className="h-3 w-3" />LE Payment
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
              {totalCount > 0 && (
                <PaginationComponent
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={limit}
                  totalItems={totalCount}
                  onPageChange={setPage}
                  onItemsPerPageChange={(v) => { setLimit(v); setPage(1); }}
                  itemsPerPageOptions={PAGE_SIZE_OPTIONS}
                  showItemsPerPage
                  showInfo
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <LeCoverLetterUploadDialog
        open={!!leCoverLetterEmpDep}
        onOpenChange={(open) => !open && setLeCoverLetterEmpDep(null)}
        candidateId=""
        candidateName={leCoverLetterEmpDep?.name}
        onUpload={(file) =>
          uploadEmployeeDependantLeCoverLetter(
            batchId,
            leCoverLetterEmpDep?.employeeId ?? "",
            leCoverLetterEmpDep?.visaImmigrationId ?? "",
            file,
          )
        }
        onSuccess={fetchEmployees}
      />
      <LePaymentUploadDialog
        open={!!lePaymentEmpDep}
        onOpenChange={(open) => !open && setLePaymentEmpDep(null)}
        candidateId=""
        candidateName={lePaymentEmpDep?.name}
        onUpload={(date, file) =>
          uploadEmployeeDependantLePayment(
            batchId,
            lePaymentEmpDep?.visaImmigrationId ?? "",
            date,
            file,
          )
        }
        onSuccess={fetchEmployees}
      />
    </div>
  );
}
