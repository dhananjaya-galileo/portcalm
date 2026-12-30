"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  getConfirmedEmployees,
  applyConfirmationChanges,
  getConfirmationChangeLog,
  getSalaryIncrementDocumentPdf,
  getDepartments,
  ConfirmedEmployee,
  ApplyChangesPayload,
  type ConfirmationChangeLogEntry,
} from "../../../../api/hris";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  UserCheck,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Building,
  Users,
  FileText,
  Mail,
  Download,
  Eye,
  Hash,
  DollarSign,
  TrendingUp,
  Award,
  X,
  ArrowUpCircle,
  ArrowRightCircle,
  History,
} from "lucide-react";
import PaginationComponent from "../../../../components/modules/hrbp/ui/PaginationComponent";
import Skeleton from "../../../../components/modules/hrbp/ui/Skeleton";
import ReusableTable from "../../../../components/modules/hrbp/ui/ReusableTable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useCallback } from "react";
import { downloadFileByKey } from "@/utils/download-file";


export default function ConfirmedEmployeesPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<ConfirmedEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Local filter state
  const [search, setSearch] = useState("");
  const [tempSearch, setTempSearch] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  // Combined filter for salary increment and promotion
  const [confirmationTypeFilter, setConfirmationTypeFilter] = useState("all"); // "all", "salaryIncrement", "promotion"

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modal state
  const [selectedEmployee, setSelectedEmployee] =
    useState<ConfirmedEmployee | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Change log (salary/promotion tracking)
  const [changeLog, setChangeLog] = useState<ConfirmationChangeLogEntry[]>([]);
  const [changeLogLoading, setChangeLogLoading] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [activeTab, setActiveTab] = useState<"employees" | "history">(
    "employees",
  );

  // Change history pagination
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(10);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historySearch, setHistorySearch] = useState("");

  // Form state
  const [salaryIncrement, setSalaryIncrement] = useState<number>(0);
  const [newLevel, setNewLevel] = useState<string>("");
  const [documentType, setDocumentType] = useState<string>("PROB-CONF");
  const [effectiveDate, setEffectiveDate] = useState<string>("");

  // PDF modal state
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfTitle, setPdfTitle] = useState<string>("");
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const handleDownloadPdf = () => {
    if (!pdfUrl || !pdfTitle) return;
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = `${pdfTitle}.pdf`.replace(/[/\\?%*:|"<>]/g, "_");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const closePdfModal = useCallback(() => {
    setPdfModalOpen(false);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }
    setPdfTitle("");
    document.body.style.overflow = "";
  }, [pdfUrl]);

  const handleViewDocument = async (entry: ConfirmationChangeLogEntry) => {
    try {
      const fileKey = entry.signedDocumentFileKey || entry.documentFileKey;

      if (!fileKey) {
        toast.error("No document file associated with this change log entry.", {
          description: "The document may have failed to generate. Try re-applying changes if available."
        });
        return;
      }

      setLoadingDocId(entry.id);
      const blob = await getSalaryIncrementDocumentPdf(fileKey);
      const url = URL.createObjectURL(
        blob.type === "application/pdf"
          ? blob
          : new Blob([blob], { type: "application/pdf" }),
      );

      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(url);
      setPdfTitle(
        `Confirmation Document - ${entry.employee?.fullName ?? "Employee"}`
      );
      document.body.style.overflow = "hidden";
      setPdfModalOpen(true);
    } catch (err) {
      console.error("View document error:", err);
      toast.error("Failed to load document");
    } finally {
      setLoadingDocId(null);
    }
  };

  useEffect(() => {
    fetchConfirmedEmployees();
  }, []);

  const fetchChangeLog = async () => {
    setChangeLogLoading(true);
    try {
      const res = await getConfirmationChangeLog({
        page: historyPage,
        limit: historyLimit,
        search: historySearch,
      });
      if (res?.success && res?.data) {
        setChangeLog(res.data.items || []);
        setHistoryTotal(res.data.totalCount || 0);
      }
    } catch (err) {
      console.error("Failed to fetch change log:", err);
    } finally {
      setChangeLogLoading(false);
    }
  };

  useEffect(() => {
    fetchChangeLog();
  }, [historyPage, historyLimit, historySearch]);

  const fetchConfirmedEmployees = async () => {
    try {
      setLoading(true);
      const response = await getConfirmedEmployees({
        page: currentPage,
        limit: itemsPerPage,
        search: search,
        division: divisionFilter,
        level: levelFilter,
        type: confirmationTypeFilter,
      });
      if (response.success) {
        setEmployees(response.data.items || []);
        setTotalItems(response.data.totalCount || 0);
      } else {
        setError(response.message || "Failed to fetch employees");
        toast.error(response.message || "Failed to fetch employees", {
          duration: 5000,
        });
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : "An error occurred while fetching data";
      setError(errorMessage);
      toast.error(errorMessage, {
        duration: 5000,
      });
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchConfirmedEmployees();
    }, 500);
    return () => clearTimeout(timer);
  }, [currentPage, itemsPerPage, search, divisionFilter, levelFilter, confirmationTypeFilter]);

  const filteredEmployees = useMemo(() => employees, [employees]);

  const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);
  useEffect(() => {
    const loadDepts = async () => {
      try {
        const res = await getDepartments();
        if (res?.success && Array.isArray(res.data)) {
          const names = res.data.map(d => d.name);
          setAvailableDepartments(["all", ...names.sort()]);
        }
      } catch (e) {
        console.error("Failed to load departments", e);
      }
    };
    loadDepts();
  }, []);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    divisionFilter,
    levelFilter,
    confirmationTypeFilter,
    itemsPerPage,
  ]);

  // Clear all filters
  const clearFilters = () => {
    setSearch("");
    setTempSearch("");
    setDivisionFilter("all");
    setLevelFilter("all");
    setConfirmationTypeFilter("all");
    toast.info("Filters cleared", {
      duration: 2000,
    });
  };

  // Count active filters
  const activeFiltersCount = [
    divisionFilter !== "all",
    levelFilter !== "all",
    search !== "",
    confirmationTypeFilter !== "all",
  ].filter(Boolean).length;

  // Helper function to check if selected document type includes salary increment
  const doesDocumentIncludeSalaryIncrement = (docType: string) => {
    return docType === "SAL-INC-CONF" || docType === "PROB-SAL-INC" || docType === "PERF-PROMO";
  };

  const handleApplyChanges = (employee: ConfirmedEmployee) => {
    setSelectedEmployee(employee);
    setSalaryIncrement(0);

    const confirmation = employee.employeeConfirmations[0];
    const performanceReview = confirmation?.review;

    // 🔥 NEW: Pre-fill salary increment from confirmation record or performance review
    if (confirmation?.salaryIncrementAmount) {
      setSalaryIncrement(confirmation.salaryIncrementAmount);
    } else if (performanceReview?.salaryIncrementAmount) {
      setSalaryIncrement(performanceReview.salaryIncrementAmount);
    }

    const isPromotion = confirmation?.isPromotion || performanceReview?.isPromotionRecommended;
    const isSalaryInc = confirmation?.isSalaryIncrement || performanceReview?.isSalaryAdjustmentRecommended;

    if (isPromotion && (confirmation?.recommendedDesignation || performanceReview?.evaluationData?.outcome?.recommendedDesignationId)) {
      // If we have a recommended designation object, use its level
      if (confirmation?.recommendedDesignation) {
        setNewLevel(confirmation.recommendedDesignation.level);
      } else {
        // Fallback to current level if we only have the ID (we can't easily get the title/level here without fetching)
        setNewLevel(employee.designation.level);
      }
    } else {
      setNewLevel(employee.designation.level);
    }

    if (confirmation?.effectiveDate) {
      setEffectiveDate(
        new Date(confirmation.effectiveDate).toISOString().slice(0, 10),
      );
    } else if (performanceReview?.evaluationData?.outcome?.effectiveDate) {
      setEffectiveDate(
        new Date(performanceReview.evaluationData.outcome.effectiveDate).toISOString().slice(0, 10),
      );
    } else {
      setEffectiveDate(new Date().toISOString().slice(0, 10));
    }

    // Auto-select type based on whether it's promotion, salary increment or just probation confirmation
    if (isPromotion) {
      setDocumentType("PERF-PROMO");
    } else if (isSalaryInc) {
      // If still in probation, suggest combined PROB-SAL-INC, otherwise just SAL-INC-CONF
      if (employee.employmentStatus === "PROBATION") {
        setDocumentType("PROB-SAL-INC");
      } else {
        setDocumentType("SAL-INC-CONF");
      }
    } else if (employee.employmentStatus === "PROBATION") {
      setDocumentType("PROB-CONF");
    } else {
      setDocumentType("PROB-CONF");
    }

    setIsModalOpen(true);
    setModalError(null);
    setSuccessMessage(null);

    // Prevent body scrolling when modal is open
    document.body.style.overflow = "hidden";
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedEmployee || !selectedEmployee.employeeConfirmations[0]) {
      const errorMessage = "No confirmation record found for this employee";
      setModalError(errorMessage);
      toast.error(errorMessage);
      return;
    }

    const confirmationId = selectedEmployee.employeeConfirmations[0].id;

    const payload: ApplyChangesPayload = {
      salaryIncrementAmount: doesDocumentIncludeSalaryIncrement(documentType) ? salaryIncrement : 0,
      newLevel: newLevel,
      documentType: documentType,
      effectiveDate: effectiveDate,
    };

    // Show loading toast
    const loadingToast = toast.loading("Applying changes...");

    try {
      setIsSubmitting(true);
      setModalError(null);

      const response = await applyConfirmationChanges(confirmationId, payload);

      // Dismiss loading toast
      toast.dismiss(loadingToast);

      if (response.success) {
        setSuccessMessage(response.message);

        // Show success toast with backend message
        toast.success(response.message || "Changes applied successfully", {
          duration: 4000,
          icon: <CheckCircle2 className="h-5 w-5 text-green-500" />,
        });

        await fetchConfirmedEmployees(); // Refresh the list
        await fetchChangeLog(); // Refresh change history

        setTimeout(() => {
          closeModal();
        }, 2000);
      } else {
        setModalError(response.message || "Failed to apply changes");

        // Show error toast with backend message
        toast.error(response.message || "Failed to apply changes", {
          duration: 5000,
          icon: <AlertTriangle className="h-5 w-5 text-red-500" />,
        });
      }
    } catch (err) {
      // Dismiss loading toast
      toast.dismiss(loadingToast);

      const errorMessage =
        err instanceof Error
          ? err.message
          : "An error occurred while applying changes";
      setModalError(errorMessage);

      // Show error toast
      toast.error(errorMessage, {
        duration: 5000,
      });

      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedEmployee(null);
    setModalError(null);
    setSuccessMessage(null);
    document.body.style.overflow = "unset";
  };

  // Get level badge color
  const getLevelColor = (level: string) => {
    switch (level?.toUpperCase()) {
      case "JUNIOR":
        return "bg-green-100 text-green-800 border-green-200";
      case "ENTRY_MID":
      case "MID":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "SENIOR":
        return "bg-purple-100 text-purple-800 border-purple-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  // Get status badge color
  const getStatusColor = (value: boolean | undefined) => {
    if (value === true) return "bg-green-100 text-green-800 border-green-200";
    if (value === false) return "bg-gray-100 text-gray-800 border-gray-200";
    return "bg-gray-100 text-gray-800 border-gray-200";
  };

  const getReviewCategory = (entry: any) => {
    // 1. Try explicit backend review type (Source of Truth)
    const backendType = entry.employeeConfirmations
      ? entry.employeeConfirmations[0]?.review?.type
      : entry.confirmation?.review?.type;

    if (backendType === "ADHOC") return "Ad-hoc";
    if (backendType === "PROBATION") return "Probation";

    // 2. Fallback to documentType (Inferred)
    // Check direct documentType (History tab) or nested (Confirmed tab)
    const docType =
      entry.documentType ||
      entry.employeeConfirmations?.[0]?.changeLogs?.[0]?.documentType;

    if (docType === "PERF-ADHOC" || docType === "ADHOC-LETTER") return "Ad-hoc";
    if (docType === "PROB-CONF" || docType === "PROB-SAL-INC") return "Probation";
    if (docType === "PERF-REN") return "Contract";

    return "Normal";
  };

  // Define table columns
  const tableColumns = [
    {
      key: "fullName",
      header: "Employee Name / Email",
      render: (item: ConfirmedEmployee) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
            <UserCheck className="h-4 w-4 text-green-600" />
          </div>
          <div>
            <div className="font-medium text-gray-900 text-sm">
              {item.fullName}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">{item.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "employeeId",
      header: "Employee No",
      render: (item: ConfirmedEmployee) => (
        <span className="text-gray-700 text-sm font-medium">
          {item.employeeNo || item.employeeId || "—"}
        </span>
      ),
    },
    {
      key: "reviewType",
      header: "Review Type",
      render: (item: ConfirmedEmployee) => (
        <Badge
          variant="outline"
          className={`text-[10px] font-semibold px-2 py-0 rounded-full border-none ${getReviewCategory(item) === "Ad-hoc"
              ? "bg-amber-50 text-amber-700"
              : "bg-indigo-50 text-indigo-700"
            }`}
        >
          {getReviewCategory(item)}
        </Badge>
      ),
    },

    {
      key: "designation",
      header: "Designation",
      render: (item: ConfirmedEmployee) => (
        <div className="flex items-center gap-2">
          <Building className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm">
            {item.designation.title}
          </span>
        </div>
      ),
    },
    {
      key: "salary",
      header: "Basic Salary",
      render: (item: ConfirmedEmployee) => (
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-gray-400" />
          <span className="text-gray-700 text-sm font-medium">
            {item.currencyType} {parseFloat(item.basicSalary).toLocaleString()}
          </span>
        </div>
      ),
    },
    {
      key: "level",
      header: "Level",
      render: (item: ConfirmedEmployee) => (
        <Badge
          variant="outline"
          className={`rounded-md text-xs font-medium py-1 px-2.5 ${getLevelColor(item.designation.level)}`}
        >
          {item.designation.level}
        </Badge>
      ),
    },
    {
      key: "confirmationType",
      header: "Confirmation Type",
      render: (item: ConfirmedEmployee) => {
        const conf = item.employeeConfirmations[0];
        const isSalary = conf?.isSalaryIncrement || conf?.review?.isSalaryAdjustmentRecommended;
        const isPromotion = conf?.isPromotion || conf?.review?.isPromotionRecommended;

        return (
          <div className="flex items-center gap-1.5 font-medium">
            {isSalary && (
              <Badge
                variant="outline"
                className="rounded-md text-[10px] uppercase font-bold py-1 px-2 flex items-center gap-1 bg-teal-50 text-teal-700 border-teal-200 shadow-xs"
                title="Salary Increment"
              >
                <ArrowUpCircle className="h-3 w-3" />
                Salary Inc
              </Badge>
            )}
            {isPromotion && (
              <Badge
                variant="outline"
                className="rounded-md text-[10px] uppercase font-bold py-1 px-2 flex items-center gap-1 bg-indigo-50 text-indigo-700 border-indigo-200 shadow-xs"
                title="Promotion"
              >
                <ArrowRightCircle className="h-3 w-3" />
                Promotion
              </Badge>
            )}
            {!isSalary && !isPromotion && (
              <span className="text-[10px] text-gray-400 font-medium px-2 py-1 rounded bg-gray-50 border border-gray-100 uppercase tracking-tighter">Confirmation Only</span>
            )}
          </div>
        );
      },
    },
    {
      key: "letter",
      header: "Letter",
      render: (item: ConfirmedEmployee) => {
        const changeLogEntry = item.employeeConfirmations[0]?.changeLogs?.[0];
        const hasKey = changeLogEntry?.documentFileKey || changeLogEntry?.signedDocumentFileKey;

        if (!changeLogEntry?.id || !hasKey) return <span className="text-gray-400">—</span>;

        return (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                e.stopPropagation();
                handleViewDocument({
                  id: changeLogEntry.id,
                  documentFileKey: changeLogEntry.documentFileKey,
                  signedDocumentFileKey: changeLogEntry.signedDocumentFileKey,
                  employee: { fullName: item.fullName }
                } as any);
              }}
              className="h-8 w-8 p-0 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
              disabled={loadingDocId === changeLogEntry.id}
              title="View Letter"
            >
              {loadingDocId === changeLogEntry.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                e.stopPropagation();
                downloadFileByKey(
                  changeLogEntry.signedDocumentFileKey || changeLogEntry.documentFileKey!,
                  `Confirmation Letter - ${item.fullName}`
                );
              }}
              className="h-8 w-8 p-0 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
              title="Download Letter"
            >
              <Download className="h-4 w-4" />
            </Button>
          </div>

        );
      },
    },
    {
      key: "action",
      header: "Actions",
      render: (item: ConfirmedEmployee) => {
        const latestChangeLog = item.employeeConfirmations[0]?.changeLogs?.[0];
        const hasAppliedChanges = latestChangeLog && (latestChangeLog.documentFileKey || latestChangeLog.signedDocumentFileKey);

        return (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              handleApplyChanges(item);
            }}
            disabled={!!hasAppliedChanges}
            className={`group/btn rounded-md text-xs h-8 px-3 ${hasAppliedChanges
              ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed"
              : "border-green-200 text-green-700 hover:bg-green-50 hover:text-green-800 hover:border-green-300"
              }`}
          >
            <div className="flex items-center gap-1.5">
              {hasAppliedChanges ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <TrendingUp className="h-3.5 w-3.5" />
              )}
              {hasAppliedChanges ? "Changes Applied" : "Apply Changes"}
              {!hasAppliedChanges && (
                <ChevronRight className="h-3.5 w-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
              )}
            </div>
          </Button>
        );
      },
    },
  ];

  // Show skeleton while loading
  if (loading && !employees.length) {
    return <Skeleton />;
  }

  return (
    <>
      <div className="min-h-screen bg-linear-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-7xl p-4 md:p-6 space-y-6">
          {/* Header Section */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center">
                  <UserCheck className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-gray-900">
                    Confirmed Employees
                  </h1>
                  <p className="text-gray-600 mt-2 text-sm">
                    View and manage employees who have been confirmed
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Error State */}
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4">
              <div className="flex items-start gap-3">
                <div className="shrink-0">
                  <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center">
                    <AlertTriangle className="h-5 w-5 text-red-600" />
                  </div>
                </div>
                <div className="flex-1">
                  <h3 className="font-medium text-red-800">
                    Error loading data
                  </h3>
                  <p className="text-sm text-red-600 mt-1">{error}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    fetchConfirmedEmployees();
                    toast.promise(fetchConfirmedEmployees, {
                      loading: "Retrying...",
                      success: "Data loaded successfully",
                      error: "Failed to load data",
                    });
                  }}
                  className="text-red-700 border-red-200 hover:bg-red-50"
                >
                  Retry
                </Button>
              </div>
            </div>
          )}

          {/* Content - Tabbed for better UX */}
          {!loading && !error && (
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as "employees" | "history")}
              className="space-y-4"
            >
              <TabsList className="h-11 bg-gray-100 p-1 rounded-lg gap-1">
                <TabsTrigger
                  value="employees"
                  className="rounded-md px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                >
                  <UserCheck className="h-4 w-4 mr-2" />
                  Confirmed Employees ({totalItems})
                </TabsTrigger>
                <TabsTrigger
                  value="history"
                  className="rounded-md px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm"
                >
                  <History className="h-4 w-4 mr-2" />
                  Change History ({historyTotal})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="employees" className="mt-4 space-y-4">
                {/* Search and Filters */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex-1 min-w-[200px] relative flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          placeholder="Search name or ID..."
                          value={tempSearch}
                          onChange={(e) => setTempSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              setSearch(tempSearch);
                            }
                          }}
                          className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition text-sm"
                        />
                        <UserCheck className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                      </div>
                      <Button
                        onClick={() => setSearch(tempSearch)}
                        className="bg-blue-600 hover:bg-blue-700 text-white h-[42px]"
                      >
                        Search
                      </Button>
                    </div>
                    <select
                      value={divisionFilter}
                      onChange={(e) => setDivisionFilter(e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 min-w-[140px]"
                    >
                      {availableDepartments.map((d) => (
                        <option key={d as string} value={d as string}>
                          {d === "all" ? "All Departments" : (d as string)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={levelFilter}
                      onChange={(e) => setLevelFilter(e.target.value)}
                      className="border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 min-w-[120px]"
                    >
                      {["all", "JUNIOR", "ENTRY_MID", "MID", "SENIOR", "LEAD"].map((l) => (
                        <option key={l as string} value={l as string}>
                          {l === "all" ? "All Levels" : (l as string).replace("_", " ")}
                        </option>
                      ))}
                    </select>
                    <select
                      value={confirmationTypeFilter}
                      onChange={(e) =>
                        setConfirmationTypeFilter(e.target.value)
                      }
                      className="border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-500 min-w-[140px]"
                    >
                      <option value="all">All Types</option>
                      <option value="salaryIncrement">Salary Inc</option>
                      <option value="promotion">Promotion</option>
                    </select>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearFilters}
                      disabled={activeFiltersCount === 0}
                      className="border-gray-300"
                    >
                      Clear
                    </Button>
                  </div>
                  {activeFiltersCount > 0 && (
                    <div className="flex items-center gap-2 text-sm">
                      <Badge className="bg-green-50 text-green-700 border-green-200">
                        {totalItems} found
                      </Badge>
                      <span className="text-gray-500">
                        ({activeFiltersCount} filter
                        {activeFiltersCount !== 1 ? "s" : ""} active)
                      </span>
                    </div>
                  )}
                </div>

                {/* Summary Cards - compact row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  <div className="border border-green-100 bg-green-50 rounded-lg p-3">
                    <p className="text-xs font-medium text-green-600">Total</p>
                    <p className="text-lg font-bold text-green-900">
                      {filteredEmployees.length}
                    </p>
                  </div>
                  <div className="border border-amber-100 bg-amber-50 rounded-lg p-3">
                    <p className="text-xs font-medium text-amber-600">
                      Salary Inc
                    </p>
                    <p className="text-lg font-bold text-amber-900">
                      {
                        employees.filter(
                          (e) => e.employeeConfirmations[0]?.isSalaryIncrement,
                        ).length
                      }
                    </p>
                  </div>
                  <div className="border border-indigo-100 bg-indigo-50 rounded-lg p-3">
                    <p className="text-xs font-medium text-indigo-600">
                      Promotion
                    </p>
                    <p className="text-lg font-bold text-indigo-900">
                      {totalItems}
                    </p>
                  </div>
                  <div className="border border-purple-100 bg-purple-50 rounded-lg p-3">
                    <p className="text-xs font-medium text-purple-600">
                      Senior
                    </p>
                    <p className="text-lg font-bold text-purple-900">
                      {
                        filteredEmployees.filter(
                          (e) =>
                            e.designation?.level === "SENIOR" ||
                            e.designation?.level === "LEAD",
                        ).length
                      }
                    </p>
                  </div>
                  <div className="border border-blue-100 bg-blue-50 rounded-lg p-3">
                    <p className="text-xs font-medium text-blue-600">Mid</p>
                    <p className="text-lg font-bold text-blue-900">
                      {
                        filteredEmployees.filter(
                          (e) => e.designation?.level === "MID",
                        ).length
                      }
                    </p>
                  </div>
                  <div className="border border-gray-100 bg-gray-50 rounded-lg p-3">
                    <p className="text-xs font-medium text-gray-600">Junior</p>
                    <p className="text-lg font-bold text-gray-900">
                      {
                        filteredEmployees.filter(
                          (e) => e.designation?.level === "JUNIOR",
                        ).length
                      }
                    </p>
                  </div>
                </div>

                {/* Employees Table */}
                <Card className="border border-gray-200 bg-white shadow-sm">
                  <CardContent className="p-0">
                    <ReusableTable
                      data={employees}
                      columns={tableColumns}
                      emptyMessage={
                        employees.length === 0
                          ? "No confirmed employees found."
                          : search ||
                            divisionFilter !== "all" ||
                            levelFilter !== "all" ||
                            confirmationTypeFilter !== "all"
                            ? "No employees match your current filters. Try adjusting your search criteria."
                            : "No confirmed employees found."
                      }
                      loading={loading}
                      hoverEffect={true}
                      striped={true}
                    />
                  </CardContent>
                </Card>

                <PaginationComponent
                  currentPage={currentPage}
                  totalPages={Math.ceil(totalItems / itemsPerPage)}
                  itemsPerPage={itemsPerPage}
                  totalItems={totalItems}
                  onPageChange={setCurrentPage}
                  onItemsPerPageChange={setItemsPerPage}
                  showItemsPerPage={true}
                  showInfo={true}
                  className="border-t border-gray-100"
                />
              </TabsContent>

              <TabsContent value="history" className="mt-4">
                <Card className="border border-gray-200 bg-white shadow-sm overflow-hidden">
                  <CardContent className="p-0">
                    <div className="p-4 border-b border-gray-100">
                      <div className="relative max-w-md">
                        <input
                          type="text"
                          placeholder="Search history by name, ID..."
                          value={historySearch}
                          onChange={(e) => setHistorySearch(e.target.value)}
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none text-sm"
                        />
                        <History className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                      </div>
                    </div>
                    {changeLogLoading ? (
                      <div className="py-12 flex items-center justify-center gap-2 text-gray-500">
                        <div className="h-5 w-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
                        <span>Loading history...</span>
                      </div>
                    ) : changeLog.length === 0 ? (
                      <div className="py-12 text-center text-gray-500">
                        <History className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                        <p className="text-sm font-medium">
                          No salary or promotion changes yet
                        </p>
                        <p className="text-xs mt-1">
                          Applied changes will appear here
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-left text-gray-500 border-b border-gray-100 bg-gray-50/50">
                                <th className="py-3 px-4 font-medium text-gray-600">
                                  Employee
                                </th>
                                <th className="py-3 px-4 font-medium text-gray-600">
                                  Review Type
                                </th>
                                <th className="py-3 px-4 font-medium text-gray-600">
                                  Previous Salary
                                </th>
                                <th className="py-3 px-4 font-medium">
                                  New Salary
                                </th>
                                <th className="py-3 px-4 font-medium">
                                  Increment
                                </th>
                                <th className="py-3 px-4 font-medium">
                                  Previous Level
                                </th>
                                <th className="py-3 px-4 font-medium">
                                  New Level
                                </th>
                                <th className="py-3 px-4 font-medium">Date</th>
                                <th className="py-3 px-4 font-medium text-right">Document</th>
                              </tr>
                            </thead>
                            <tbody>
                              {changeLog.map((entry) => (
                                <tr
                                  key={entry.id}
                                  className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                                >
                                  <td className="py-3 px-4">
                                    <div className="flex flex-col">
                                      <p className="font-medium text-gray-900">
                                        {entry.employee?.fullName ?? "—"}
                                      </p>
                                      <p className="text-[10px] text-gray-400">
                                        {entry.employee?.employeeNo || entry.employee?.employeeId || entry.employeeId || "—"}
                                      </p>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <Badge
                                      variant="outline"
                                      className={`text-[10px] font-semibold px-2 py-0 rounded-full border-none ${getReviewCategory(entry) === "Ad-hoc"
                                          ? "bg-amber-50 text-amber-700"
                                          : "bg-indigo-50 text-indigo-700"
                                        }`}
                                    >
                                      {getReviewCategory(entry)}
                                    </Badge>
                                  </td>
                                  <td className="py-3 px-4 text-gray-700">
                                    {entry.employee?.currencyType ?? "USD"}{" "}
                                    {entry.previousSalary ? parseFloat(
                                      entry.previousSalary,
                                    ).toLocaleString() : "—"}
                                  </td>
                                  <td className="py-3 px-4 text-gray-700 font-medium">
                                    {entry.employee?.currencyType ?? "USD"}{" "}
                                    {entry.newSalary ? parseFloat(entry.newSalary).toLocaleString() : "—"}
                                  </td>
                                  <td className="py-3 px-4">
                                    {entry.salaryIncrementAmount != null ? (
                                      <span className="text-green-600 font-medium">
                                        +{entry.employee?.currencyType ?? "USD"}{" "}
                                        {entry.salaryIncrementAmount.toLocaleString()}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400">—</span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-gray-600">
                                    {entry.previousLevel ??
                                      entry.previousDesignationTitle ??
                                      "—"}
                                  </td>
                                  <td className="py-3 px-4">
                                    {(entry.newLevel ??
                                      entry.newDesignationTitle) ? (
                                      <span className="font-medium text-indigo-600">
                                        {entry.newLevel ??
                                          entry.newDesignationTitle}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400">—</span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-gray-500 text-xs">
                                    {new Date(entry.appliedAt).toLocaleDateString()}
                                  </td>
                                  <td className="py-3 px-4 text-gray-500 text-xs text-right">
                                    <div className="flex justify-end">
                                      {entry.documentFileKey ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-8 gap-1.5 text-xs border-green-200 text-green-700 hover:bg-green-50"
                                          onClick={() => handleViewDocument(entry)}
                                          disabled={loadingDocId === entry.id}
                                        >
                                          {loadingDocId === entry.id ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          ) : (
                                            <FileText className="h-3.5 w-3.5" />
                                          )}
                                          View
                                        </Button>
                                      ) : (
                                        <span className="text-gray-400 text-xs">—</span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <PaginationComponent
                          currentPage={historyPage}
                          totalPages={Math.ceil(historyTotal / historyLimit)}
                          itemsPerPage={historyLimit}
                          totalItems={historyTotal}
                          onPageChange={setHistoryPage}
                          onItemsPerPageChange={setHistoryLimit}
                          showItemsPerPage={true}
                          showInfo={true}
                          className="border-t border-gray-100"
                        />
                      </>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>

      {/* Enhanced Modal with Blur Background */}
      {isModalOpen && selectedEmployee && (
        <ModalPortal>
          <div className="fixed inset-0 z-50">
            {/* Backdrop with blur */}
            <div
              className="absolute inset-0 bg-black/30 backdrop-blur-sm"
              onClick={closeModal}
            />

            {/* Modal Container - Centered */}
            <div className="absolute inset-0 overflow-y-auto">
              <div className="flex min-h-full items-center justify-center p-4">
                <div
                  className={`relative w-full ${successMessage ? 'max-w-[400px] p-8' : 'max-w-3xl'} transform overflow-hidden rounded-2xl bg-white shadow-2xl transition-all`}
                  onClick={(e) => e.stopPropagation()}
                >
                  {successMessage ? (
                    <div className="flex flex-col items-center justify-center text-center">
                      <div className="h-16 w-16 rounded-full bg-green-100/80 flex items-center justify-center mb-4">
                        <CheckCircle2 className="h-8 w-8 text-green-500" strokeWidth={2.5} />
                      </div>
                      <h4 className="text-[22px] font-bold text-gray-900 mb-2">
                        Success!
                      </h4>
                      <p className="text-[15px] text-gray-500 mb-8">{successMessage}</p>
                      <button
                        onClick={closeModal}
                        className="w-full py-3 bg-[#00a651] hover:bg-[#009247] text-white rounded-xl font-bold transition-colors shadow-sm active:scale-[0.98]"
                      >
                        OK
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Modal Header */}
                      <div className="flex items-center justify-between p-5 border-b border-gray-100">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-green-100 flex items-center justify-center">
                            <TrendingUp className="h-5 w-5 text-green-600" />
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900">
                              Apply Changes
                            </h3>
                            <p className="text-sm text-gray-500">
                              {selectedEmployee.fullName}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={closeModal}
                          className="rounded-lg p-1 hover:bg-gray-100 transition-colors"
                        >
                          <X className="h-5 w-5 text-gray-500" />
                        </button>
                      </div>

                      {/* Modal Body */}
                      <div className="p-5">
                        <form onSubmit={handleModalSubmit} className="space-y-5">
                        {modalError && (
                          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                            <div className="flex items-center gap-2 text-red-700">
                              <AlertTriangle className="h-4 w-4" />
                              <span className="text-sm font-medium">
                                {modalError}
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {/* Left Column: Current Status & Info */}
                          <div className="space-y-4">
                            <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 h-full flex flex-col">
                              <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-4">
                                <Users className="h-3 w-3" />
                                Current Employment Details
                              </div>

                              <div className="space-y-3.5 flex-1">
                                <div className="flex justify-between items-start pb-2.5 border-b border-gray-100">
                                  <span className="text-xs text-gray-500">Designation / Level</span>
                                  <div className="text-right">
                                    <p className="text-xs font-semibold text-slate-900 leading-tight">{selectedEmployee.designation.title}</p>
                                    <Badge className={`text-[9px] h-4.5 mt-1 ${getLevelColor(selectedEmployee.designation.level)}`}>
                                      {selectedEmployee.designation.level}
                                    </Badge>
                                  </div>
                                </div>

                                <div className="flex justify-between items-center pb-2.5 border-b border-gray-100">
                                  <span className="text-xs text-gray-500">Current Salary</span>
                                  <span className="text-xs font-bold text-gray-900">
                                    {selectedEmployee.currencyType}{" "}
                                    {parseFloat(selectedEmployee.basicSalary).toLocaleString()}
                                  </span>
                                </div>

                                <div className="space-y-2.5">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs text-gray-500">Salary Increment Recommended</span>
                                    <Badge className={getStatusColor(selectedEmployee.employeeConfirmations[0]?.isSalaryIncrement)}>
                                      {selectedEmployee.employeeConfirmations[0]?.isSalaryIncrement ? "Yes" : "No"}
                                    </Badge>
                                  </div>
                                  {selectedEmployee.employeeConfirmations[0]?.salaryIncrementAmount && (
                                    <div className="flex justify-between items-center pl-4 -mt-1 border-l-2 border-green-200">
                                      <span className="text-[10px] text-gray-400 font-medium italic">Recommended Increment</span>
                                      <span className="text-[10px] font-bold text-green-600">
                                        +{selectedEmployee.currencyType} {selectedEmployee.employeeConfirmations[0].salaryIncrementAmount.toLocaleString()}
                                      </span>
                                    </div>
                                  )}
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs text-gray-500">Promotion Recommended</span>
                                    <Badge className={getStatusColor(selectedEmployee.employeeConfirmations[0]?.isPromotion)}>
                                      {selectedEmployee.employeeConfirmations[0]?.isPromotion ? "Yes" : "No"}
                                    </Badge>
                                  </div>
                                </div>

                                {selectedEmployee.employeeConfirmations[0]?.isPromotion && selectedEmployee.employeeConfirmations[0]?.recommendedDesignation && (
                                  <div className="mt-3 p-3 rounded-lg bg-indigo-50 border border-indigo-100 shadow-sm animate-in fade-in slide-in-from-top-1">
                                    <div className="flex items-center gap-1.5 text-[9px] font-bold text-indigo-600 uppercase mb-1.5">
                                      <Award className="h-3 w-3" />
                                      Approved Promotion Plan
                                    </div>
                                    <div className="flex justify-between items-center">
                                      <span className="text-xs font-bold text-indigo-900 leading-tight">
                                        {selectedEmployee.employeeConfirmations[0].recommendedDesignation.title}
                                      </span>
                                      <Badge className={`text-[9px] h-4.5 ${getLevelColor(selectedEmployee.employeeConfirmations[0].recommendedDesignation.level)}`}>
                                        {selectedEmployee.employeeConfirmations[0].recommendedDesignation.level}
                                      </Badge>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {selectedEmployee.employeeConfirmations[0]?.review?.evaluationData && (
                                <div className="mt-4 p-4 rounded-xl border border-teal-100 bg-teal-50/50 space-y-3 animate-in fade-in slide-in-from-top-2">
                                  <div className="flex items-center gap-2 text-[10px] font-bold text-teal-700 uppercase tracking-widest">
                                    <FileText className="h-3.5 w-3.5" />
                                    Evaluation Outcome Summary
                                  </div>

                                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                                    <div className="flex justify-between border-b border-teal-100/50 pb-1">
                                      <span className="text-teal-600">Attendance</span>
                                      <span className="font-bold text-teal-900">{selectedEmployee.employeeConfirmations[0].review.evaluationData.criteria?.attendance}/5</span>
                                    </div>
                                    <div className="flex justify-between border-b border-teal-100/50 pb-1">
                                      <span className="text-teal-600">Punctuality</span>
                                      <span className="font-bold text-teal-900">{selectedEmployee.employeeConfirmations[0].review.evaluationData.criteria?.punctuality}/5</span>
                                    </div>
                                    <div className="flex justify-between border-b border-teal-100/50 pb-1">
                                      <span className="text-teal-600">Knowledge</span>
                                      <span className="font-bold text-teal-900">{selectedEmployee.employeeConfirmations[0].review.evaluationData.criteria?.knowledgeOfWork}/5</span>
                                    </div>
                                    <div className="flex justify-between border-b border-teal-100/50 pb-1">
                                      <span className="text-teal-600">Teamwork</span>
                                      <span className="font-bold text-teal-900">{selectedEmployee.employeeConfirmations[0].review.evaluationData.criteria?.teamwork}/5</span>
                                    </div>
                                  </div>

                                  {selectedEmployee.employeeConfirmations[0].review.evaluationData.meta?.feedback && (
                                    <div className="pt-1">
                                      <span className="text-[10px] font-bold text-teal-700 uppercase block mb-1">Supervisor Feedback:</span>
                                      <p className="text-[11px] text-teal-900 leading-relaxed italic bg-white/50 p-2 rounded-lg border border-teal-100/30">
                                        "{selectedEmployee.employeeConfirmations[0].review.evaluationData.meta.feedback}"
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="mt-4 pt-3 border-t border-gray-100 italic text-[9px] text-gray-400">
                                Please review the recommendation above before applying the changes.
                              </div>
                            </div>
                          </div>

                          {/* Right Column: Action Form */}
                          <div className="space-y-5">
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-2.5 flex items-center gap-2">
                                <FileText className="h-3.5 w-3.5 text-green-600" />
                                Select Document Type
                              </label>
                              <div className="grid grid-cols-1 gap-2">
                                <label className={`flex items-center p-3 border rounded-xl cursor-pointer transition-all ${documentType === 'PROB-CONF' ? 'bg-green-50 border-green-300 ring-1 ring-green-100' : 'bg-white border-gray-200 hover:border-gray-300'}`}>
                                  <input
                                    type="radio"
                                    name="docType"
                                    value="PROB-CONF"
                                    checked={documentType === 'PROB-CONF'}
                                    onChange={(e) => setDocumentType(e.target.value)}
                                    className="h-3.5 w-3.5 text-green-600 border-gray-300 focus:ring-green-500"
                                  />
                                  <div className="ml-2.5">
                                    <p className="text-xs font-semibold text-gray-900 leading-none">Probation Confirmation</p>
                                    <p className="text-[9px] text-gray-500 mt-1">Standard confirmation without salary changes</p>
                                  </div>
                                </label>

                                {(selectedEmployee.employeeConfirmations[0]?.isSalaryIncrement || selectedEmployee.employeeConfirmations[0]?.isPromotion) && (
                                  <label className={`flex items-center p-3 border rounded-xl cursor-pointer transition-all ${documentType === 'SAL-INC-CONF' ? 'bg-green-50 border-green-300 ring-1 ring-green-100' : 'bg-white border-gray-200 hover:border-gray-300'}`}>
                                    <input
                                      type="radio"
                                      name="docType"
                                      value="SAL-INC-CONF"
                                      checked={documentType === 'SAL-INC-CONF'}
                                      onChange={(e) => setDocumentType(e.target.value)}
                                      className="h-3.5 w-3.5 text-green-600 border-gray-300 focus:ring-green-500"
                                    />
                                    <div className="ml-2.5">
                                      <p className="text-xs font-semibold text-gray-900 leading-none">Salary Increment Confirmation</p>
                                      <p className="text-[9px] text-gray-500 mt-1">Applied for existing confirmed employees</p>
                                    </div>
                                  </label>
                                )}

                                {selectedEmployee.employeeConfirmations[0]?.isSalaryIncrement && (
                                  <label className={`flex items-center p-3 border rounded-xl cursor-pointer transition-all ${documentType === 'PROB-SAL-INC' ? 'bg-green-50 border-green-300 ring-1 ring-green-100' : 'bg-white border-gray-200 hover:border-gray-300'}`}>
                                    <input
                                      type="radio"
                                      name="docType"
                                      value="PROB-SAL-INC"
                                      checked={documentType === 'PROB-SAL-INC'}
                                      onChange={(e) => setDocumentType(e.target.value)}
                                      className="h-3.5 w-3.5 text-green-600 border-gray-300 focus:ring-green-500"
                                    />
                                    <div className="ml-2.5">
                                      <p className="text-xs font-semibold text-gray-900 leading-none">Probation & Salary Increment</p>
                                      <p className="text-[9px] text-gray-500 mt-1">Combined letter for new confirmations</p>
                                    </div>
                                  </label>
                                )}

                                {selectedEmployee.employeeConfirmations[0]?.isPromotion && (
                                  <label className={`flex items-center p-3 border rounded-xl cursor-pointer transition-all ${documentType === 'PERF-PROMO' ? 'bg-green-50 border-green-300 ring-1 ring-green-100' : 'bg-white border-gray-200 hover:border-gray-300'}`}>
                                    <input
                                      type="radio"
                                      name="docType"
                                      value="PERF-PROMO"
                                      checked={documentType === 'PERF-PROMO'}
                                      onChange={(e) => setDocumentType(e.target.value)}
                                      className="h-3.5 w-3.5 text-green-600 border-gray-300 focus:ring-green-500"
                                    />
                                    <div className="ml-2.5">
                                      <p className="text-xs font-semibold text-gray-900 leading-none">Promotion with Salary Increment</p>
                                      <p className="text-[9px] text-gray-500 mt-1">Official promotion and role upgrade</p>
                                    </div>
                                  </label>
                                )}
                              </div>
                            </div>

                            {/* Salary Increment Input - shown only when document type includes salary increment */}
                            {doesDocumentIncludeSalaryIncrement(documentType) && (
                              <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                                  Increment Amount
                                </label>
                                <div className="relative">
                                  <DollarSign className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                                  <input
                                    type="number"
                                    id="salaryIncrement"
                                    min="0"
                                    step="0.01"
                                    value={salaryIncrement}
                                    onChange={(e) => setSalaryIncrement(parseFloat(e.target.value) || 0)}
                                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none transition text-sm bg-white"
                                    placeholder="0.00"
                                    required={doesDocumentIncludeSalaryIncrement(documentType)}
                                  />
                                </div>
                                <p className="text-[10px] text-gray-400 mt-1.5">
                                  Enter the amount to increase the employee's salary by
                                </p>
                              </div>
                            )}

                            {/* Hidden but sent to backend via state */}

                            <div className="flex gap-2.5 pt-2">
                              <Button
                                type="button"
                                variant="outline"
                                onClick={closeModal}
                                className="flex-1 py-4 h-auto rounded-xl border-gray-200 text-gray-600 hover:bg-gray-50 font-semibold text-sm"
                                disabled={isSubmitting}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="submit"
                                className="flex-1 py-4 h-auto bg-green-600 hover:bg-green-700 text-white rounded-xl shadow-lg shadow-green-100 font-semibold text-sm group"
                                disabled={isSubmitting}
                              >
                                {isSubmitting ? (
                                  <div className="flex items-center gap-2">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    <span>Applying...</span>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <CheckCircle2 className="h-4 w-4" />
                                    <span>Apply Changes</span>
                                  </div>
                                )}
                              </Button>
                            </div>
                          </div>
                        </div>
                      </form>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {/* PDF viewer modal */}
      {pdfModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50">
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={closePdfModal}
              aria-hidden
            />
            <div className="absolute inset-0 flex items-center justify-center p-2 sm:p-4">
              <div
                className="relative flex flex-col w-full max-w-7xl max-h-[95vh] bg-white rounded-xl shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50 shrink-0">
                  <h3 className="font-semibold text-gray-900 truncate pr-4">
                    {pdfTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={closePdfModal}
                    className="rounded-lg p-2 hover:bg-slate-200 transition-colors shrink-0"
                    aria-label="Close"
                  >
                    <X className="h-5 w-5 text-slate-600" />
                  </button>

                </div>
                <div className="flex-1 min-h-0 bg-gray-100">
                  {pdfUrl && (
                    <iframe
                      src={`${pdfUrl}#toolbar=1&navpanes=1&scrollbar=1`}
                      title="Confirmation Document"
                      className="w-full h-full min-h-[85vh] border-0 outline-none"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}